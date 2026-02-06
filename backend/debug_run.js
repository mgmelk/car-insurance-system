import { spawn } from 'child_process';
import fs from 'fs';

const out = fs.openSync('./debug_out.log', 'w');
const err = fs.openSync('./debug_err.log', 'w');

const subprocess = spawn('node', ['server.js'], {
    stdio: ['ignore', out, err]
});

// Wait a bit then exit
setTimeout(() => {
    console.log("Exiting debug run");
    process.exit(0);
}, 5000);
