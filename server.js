import { RPCServer, RPCClient } from 'ocpp-rpc';
import express from 'express';

const app = express();
const httpServer = app.listen(3000, '0.0.0.0', () => {
    console.log('HTTP server running on port 3000');
});

const rpcServer = new RPCServer();
httpServer.on('upgrade', rpcServer.handleUpgrade);

// rpcServer.auth((accept, reject, handshake) => {
//     // accept the incoming client
//     accept({
//         // anything passed to accept() will be attached as a 'session' property of the client.
//         sessionId: 'XYZ123'
//     });
// });

rpcServer.on('client', client => {
    
    // RPC client connected
    client.call('Say', `Hello, ${client.identity}!`);
});

// // create a simple client to connect to the server
// const cli = new RPCClient({
//     endpoint: 'ws://localhost:3000',
//     identity: 'XYZ123'
// });

// cli.handle('Say', ({params}) => {
//     console.log('Server said:', params);
// });

// await cli.connect();