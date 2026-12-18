import { zstdDecompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';

// Format notes at https://github.com/rojo-rbx/rbx-dom/blob/master/docs/binary.md
function check(ok) {
  if (!ok) throw Error('This file is incomplete, too large or uses an unsupported format.');
}
function lz4(data, size) {
  const out = Buffer.alloc(size);
  let i = 0,
    j = 0;
  function length(n) {
    if (n === 15) {
      let b;
      do {
        check(i < data.length);
        b = data[i++];
        n += b;
      } while (b === 255);
    }
    return n;
  }
  while (i < data.length) {
    const token = data[i++];
    let n = length(token >> 4);
    check(i + n <= data.length && j + n <= size);
    data.copy(out, j, i, i + n);
    i += n;
    j += n;
    if (i === data.length) break;
    const offset = data.readUInt16LE(i);
    i += 2;
    check(offset > 0 && offset <= j);
    n = length(token & 15) + 4;
    check(j + n <= size);
    for (let k = 0; k < n; k++) out[j + k] = out[j - offset + k];
    j += n;
  }
  check(j === size);
  return out;
}
function column(b, start, n, i) {
  return (b[start + i] << 24 | b[start + n + i] << 16 | b[start + 2 * n + i] << 8 | b[start + 3 * n + i]) >>> 0;
}
function refs(b, start, n) {
  check(n <= 500000 && start + 4 * n <= b.length);
  let value = 0;
  return Array.from({
    length: n
  }, (_, i) => {
    const u = column(b, start, n, i);
    value += u >>> 1 ^ -(u & 1);
    return value;
  });
}
const hash = b => createHash('sha256').update(b).digest('hex');
export function inspect(bytes, includeSource = true) {
  if (bytes.subarray(0, 14).toString('hex') !== '3c726f626c6f782189ff0d0a1a0a') throw Error('Pick a binary .rbxl or .rbxm file. XML saves need converting in Studio first.');
  const classes = new Map(),
    objects = new Map(),
    columns = [],
    links = [];
  let pos = 32,
    total = 0,
    done = false,
    budget = 0,
    fields = 0,
    parents = false;
  while (pos < bytes.length) {
    const kind = bytes.toString('ascii', pos, pos + 4).replace(/\0/g, '');
    const compressed = bytes.readUInt32LE(pos + 4),
      size = bytes.readUInt32LE(pos + 8);
    pos += 16;
    total += size;
    check(size <= 128 * 1024 ** 2 && total <= 512 * 1024 ** 2 && pos + (compressed || size) <= bytes.length);
    const packed = bytes.subarray(pos, pos + (compressed || size));
    pos += packed.length;
    const b = !compressed ? packed : packed.readUInt32LE(0) === 0xfd2fb528 ? zstdDecompressSync(packed, {
      maxOutputLength: size
    }) : lz4(packed, size);
    check(b.length === size);
    let p = 0;
    const u32 = () => {
      const x = b.readUInt32LE(p);
      p += 4;
      return x;
    };
    function string() {
      const n = u32();
      check(p + n <= size);
      const text = b.toString('utf8', p, p + n);
      p += n;
      return text;
    }
    if (kind === 'INST') {
      const id = u32(),
        name = string();
      p++;
      const n = u32(),
        list = refs(b, p, n);
      check(!classes.has(id) && objects.size + n <= 500000 && name.length < 512);
      classes.set(id, {
        name,
        list
      });
      for (const ref of list) {
        check(ref >= 0 && !objects.has(ref));
        objects.set(ref, {
          ref,
          class: name,
          name,
          parent: -1,
          properties: Object.create(null)
        });
      }
    } else if (kind === 'PROP') {
      const c = classes.get(u32()),
        prop = string(),
        type = b[p++];
      check(c && type && prop.length < 512);
      const n = c.list.length;
      if (![1, 2, 3, 4, 0x12, 0x13, 0x0e].includes(type)) {
        columns.push({
          class: c.name,
          property: prop,
          type,
          sha256: hash(b.subarray(p))
        });
        continue;
      }
      check((fields += n) <= 6000000);
      const targets = type === 19 ? refs(b, p, n) : null;
      for (let i = 0; i < n; i++) {
        const o = objects.get(c.list[i]);
        let value;
        if (type === 1) {
          const start = p;
          value = string();
          if (prop === 'Name') {
            check(value.length <= 4096);
            o.name = value;
            continue;
          }
          if (prop === 'Source') {
            o.scriptHash = hash(b.subarray(start + 4, p));
            if (includeSource) o.source = value;
            continue;
          }
          if (value.includes('\0') || value.length > 4096) value = {
            bytes: p - start - 4,
            sha256: hash(b.subarray(start + 4, p))
          };
        } else if (type === 2) {
          check(p + i < size);
          value = !!b[p + i];
        } else if (targets) {
          links.push([o, prop, targets[i]]);
          continue;
        } else {
          const stride = type === 14 ? 3 : 1;
          check(p + n * 4 * stride <= size);
          const raw = column(b, p, n, i);
          if (type === 3) value = raw >>> 1 ^ -(raw & 1);else if (type === 18) value = raw;else {
            const float = k => {
              const bits = column(b, p + n * 4 * k, n, i);
              const f = Buffer.allocUnsafe(4);
              f.writeInt32LE(bits >>> 1 | bits << 31);
              const v = f.readFloatLE();
              return Number.isFinite(v) ? v : String(v);
            };
            value = stride === 3 ? [0, 1, 2].map(float) : float(0);
          }
        }
        o.properties[prop] = value;
      }
    } else if (kind === 'PRNT') {
      p++;
      const n = u32(),
        child = refs(b, p, n),
        parent = refs(b, p + n * 4, n);
      check(!parents && n === objects.size && new Set(child).size === n);
      parents = true;
      child.forEach((id, i) => {
        check(objects.has(id));
        objects.get(id).parent = parent[i];
      });
    } else if (kind === 'END') {
      done = true;
      break;
    }
  }
  check(done && parents && bytes.readUInt32LE(16) === classes.size && bytes.readUInt32LE(20) === objects.size);
  function pathOf(ref, depth = 0) {
    if (ref === -1) return '';
    const o = objects.get(ref);
    check(o && depth < 256);
    if (o.path) return o.path;
    const path = pathOf(o.parent, depth + 1) + '/' + o.name.replaceAll('~', '~0').replaceAll('/', '~1');
    check((budget += path.length) < 48000000);
    return o.path = path;
  }
  for (const o of objects.values()) pathOf(o.ref);
  for (const [o, prop, target] of links) o.properties[prop] = target === -1 ? null : objects.get(target)?.path ?? 'Unknown reference';
  return {
    sha256: hash(bytes),
    objects: [...objects.values()],
    columns
  };
}
