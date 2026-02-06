const net = require('net');

const port = 5000;
const server = net.createServer();

server.once('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.log(`Port ${port} is currently in use.`);
    } else {
        console.log(`Error checking port ${port}: ${err.message}`);
    }
});

server.once('listening', () => {
    console.log(`Port ${port} is available.`);
    server.close();
});

server.listen(port);
