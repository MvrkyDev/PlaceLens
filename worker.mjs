import { parentPort, workerData } from 'node:worker_threads';
import { inspect } from './reader.mjs';
parentPort.postMessage(inspect(Buffer.from(workerData), true));
