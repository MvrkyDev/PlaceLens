# PlaceLens – Roblox Place Explorer

**[Download PlaceLens.exe for Windows x64](https://github.com/MvrkyDev/PlaceLens/releases/download/v0.1.0-beta.1/PlaceLens.exe)** · [SHA-256](https://github.com/MvrkyDev/PlaceLens/releases/download/v0.1.0-beta.1/SHA256SUMS.txt) · [Release notes](https://github.com/MvrkyDev/PlaceLens/releases/tag/v0.1.0-beta.1)

**Beta · v0.1.0-beta.1**

Open a binary Roblox place or model, search the object tree and read scripts without launching Studio. Export the full report or just the scripts as JSON.

![Pick a binary save and open it.](docs/start.png)

## Getting started

1. Download **PlaceLens.exe** and double-click it. The app opens in your default browser. There’s no installer or separate Node.js download.
2. Keep the terminal window open while you work. If the browser doesn’t open, copy the address from the terminal.
3. Click **Quit PlaceLens** when you’re done. Closing the tab alone leaves the app running.

This beta is unsigned. You can compare the download with [SHA256SUMS.txt](https://github.com/MvrkyDev/PlaceLens/releases/download/v0.1.0-beta.1/SHA256SUMS.txt) by running `Get-FileHash .\PlaceLens.exe` in PowerShell from your download folder.

The interface runs on this computer. There’s no sign-in or telemetry.

## Try it

1. Choose a binary `.rbxl` or `.rbxm` save and click **Open place**.
2. Search by name, path or class. Click a row to see its properties and any attached source. **Scripts only** narrows the list.
3. Save the full JSON report or just the script paths and text. A save can contain confidential code. Keep your exports private.

## What the reader understands

It reads the instance tree, strings, booleans, 32-bit integers and floats, enum numbers, Vector3 values and object references. Large or binary strings can appear as hashes. Other property types, including transforms, are listed by class and column hash. It does not run scripts. It cannot recover source missing from a save.

Raw, LZ4 and Zstandard chunks are supported. The file limit is 128 MiB with up to 500,000 objects and 512 MiB of expanded chunks. Very large saves may hit memory limits earlier. XML files are outside this preview.

Format reference · [Roblox binary format notes from rbx-dom](https://github.com/rojo-rbx/rbx-dom/blob/master/docs/binary.md). Independent project, unaffiliated with Roblox.

## Building the Windows app

Developers need Windows x64, Python 3.11 or newer and the official Node.js 26.15.1 Windows x64 ZIP. Verify the ZIP against the official checksums and extract it. Pass the full path to that copy of node.exe to the build script.

```powershell
python build.py "C:\Tools\node-v26.15.1-win-x64\node.exe"
```

The executable in **build** includes the UI, worker, runtime and licences. No extra files are needed at runtime. To test it, set TEST_EXE to its full path before running the browser test. The test launches the app in an empty folder with only the Windows system directory on PATH.

## Examples

The examples use a fictional harbour scene.

Expand a row to read a script and its properties.

![Expand a row to read a script and its properties.](docs/example.png)

Switch to scripts only and filter by name.

![Switch to scripts only and filter by name.](docs/feature.png)

## Building the Windows app

Developers need Windows x64, Python 3.11 or newer and the official Node.js 26.15.1 Windows x64 ZIP. Verify the ZIP against the official checksums and extract it. Pass the full path to that copy of node.exe to the build script.

```powershell
python build.py "C:\Tools\node-v26.15.1-win-x64\node.exe"
```

The executable in **build** includes the UI, worker, runtime and licences. No extra files are needed at runtime. To test it, set TEST_EXE to its full path before running the browser test. The test launches the app in an empty folder with only the Windows system directory on PATH.

## Run the browser test

For development, use Node.js 24 with Playwright 1.62.1 and its Chromium browser available. Run `node test.cjs` from this folder. The test uses temporary examples and needs no private project files.

## Licence

The app code is available under the [MIT licence](LICENSE). The embedded Node.js runtime and its dependencies have [separate notices](RUNTIME-LICENSE.txt). Both are available inside the app.
