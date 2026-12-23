import { RPCServer, createRPCError } from 'ocpp-rpc';

import express from 'express';

const rpcServer = new RPCServer({
    protocols: ['ocpp1.6'], // server accepts ocpp1.6 subprotocol
    strictMode: true,       // enable strict validation of requests & responses
});

const app = express();
app.use(express.json());

/*
Handle incoming HTTP requests for sending commands to charging stations
*/
app.post('/charger/command/:method/:chargerId', async (req, res) => {

    try {
        const { method, chargerId } = req.params;
        const params = req.body;

        const response = await sendCommand(
            chargerId,
            method,
            params
        );

        res.json({
            success: true,
            response
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            error: error.message
        });

    }
});

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK'
    });
});

const httpServer = app.listen(3000, '0.0.0.0', () => {
    console.log('HTTP server running on port 3000');
});
httpServer.on('upgrade', rpcServer.handleUpgrade);

// Store connected charging stations
const chargers = new Map();

rpcServer.auth((accept, reject, handshake) => {

    console.log('CPO Handshake.identity:', handshake.identity);
    console.log('CPO Handshake.password:', handshake.password);
    // accept the incoming client
    accept({
        // anything passed to accept() will be attached as a 'session' property of the client.
        sessionId: 'XYZ123'
    });
});

/*
Handle incoming client connections; CPO -> CSMS
Implemented:
- BootNotification
- Heartbeat
- StatusNotification
- StartTransaction
- StopTransaction
- MeterValues
- Authorize
- Wildcard handler for unimplemented methods
Not Yet Implemented:
- FirmwareStatusNotification
- DiagnosticsStatusNotification

client.identity is the chargerId of the connected charging station. eg. SIM_001
The CPO will be referred as its client.identity
*/
rpcServer.on('client', async (client) => {
    console.log(`Session ID: ${client.session.sessionId} connected!`); // `XYZ123 connected!`

    const chargerId = client.identity;

    console.log(`Charger ID connected: ${chargerId}`);

    // Store the client connection
    chargers.set(chargerId, client);

    // create a specific handler for handling BootNotification requests
    client.handle('BootNotification', ({params}) => {
        console.log(`Server got BootNotification from ${client.identity}:`, params);

        // respond to accept the client
        return {
            status: "Accepted",
            interval: 60,
            currentTime: new Date().toISOString()
        };
    });

    // create a specific handler for handling Heartbeat requests
    client.handle('Heartbeat', ({params}) => {
        console.log(`Server got Heartbeat from ${client.identity}:`, params);

        // respond with the server's current time.
        return {
            currentTime: new Date().toISOString()
        };
    });

    // create a specific handler for handling StatusNotification requests
    client.handle('StatusNotification', ({params}) => {
        console.log(`Server got StatusNotification from ${client.identity}:`, params);
        return {};
    });

    // create a specific handler for handling StartTransaction requests
    client.handle('StartTransaction', ({params}) => {
        console.log(`Server got StartTransaction from ${client.identity}:`, params);
        return {
            idTagInfo: {
                status: "Accepted",
                expiryDate: new Date(Date.now() + 3600 * 1000).toISOString()
            },
            transactionId: Math.floor(Math.random() * 1000000)
        };
    });

    // create a specific handler for handling StopTransaction requests
    client.handle('StopTransaction', ({params}) => {
        console.log(`Server got StopTransaction from ${client.identity}:`, params);
        return {
            idTagInfo: {
                status: "Accepted",
                expiryDate: new Date(Date.now() + 3600 * 1000).toISOString()
            },
        };
    });

    // create a specific handler for handling MeterValues requests
    client.handle('MeterValues', ({params}) => {
        console.log(`Server got MeterValues from ${client.identity}:`, JSON.stringify(params, null, 2));
        return {};
    });

    // create a specific handler for handling StopTransaction requests
    client.handle('Authorize', ({params}) => {
        console.log(`Server got Authorize from ${client.identity}:`, JSON.stringify(params, null, 2));
        return {
            idTagInfo: {
                status: "Accepted",
                expiryDate: new Date(Date.now() + 3600 * 1000).toISOString()
            },
        };
    });

    // create a wildcard handler to handle any RPC method
    client.handle(({method, params}) => {
        // This handler will be called if the incoming method cannot be handled elsewhere.
        console.log(`Server got ${method} from ${client.identity}:`, params);

        // throw an RPC error to inform the server that we don't understand the request.
        throw createRPCError("NotImplemented");
    });
});

/*
Outbound RPC commands can be sent to the charger based on:
chargerId:
method:
params:

*/
// Function to send an RPC command to a charger
async function sendCommand(chargerId, method, params) {

    const client = chargers.get(chargerId);

    if (!client) {
        throw new Error(
            `Charger ID: ${chargerId} is not connected`
        );
    }

    try {
        const response = await client.call(method, params);

        console.log('Command response:', response);

        return response;

    } catch (error) {
        console.error('Command failed:', error);
        throw error;
    }
}

// await rpcServer.listen(3001);