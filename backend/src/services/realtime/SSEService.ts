import type { Response } from 'express';
import { LogLevels, logService } from "../../utils/logger.js";

interface SSEClient {
    id: string;
    topic: string; // e.g., 'table:orders_table'
    res: Response;
}

export class SSEService {
    private static instance: SSEService;
    private readonly clients: Map<string, SSEClient> = new Map();

    private constructor() {
        // Send a keep-alive ping every 30s to prevent proxies/Cloudflare from killing idle connections
        setInterval(() => {
            try {
                this.sendHeartbeat();
            } catch (error) {
                logService("SSEService", "constructor", LogLevels.ERROR, "Unexpected error in heartbeat interval", {
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        }, 30000);
    }

    public static getInstance(): SSEService {
        if (!SSEService.instance) {
            logService("SSEService", "getInstance", LogLevels.DEBUG, "SSEService singleton initialized");
            SSEService.instance = new SSEService();
        }
        return SSEService.instance;
    }

    public addClient(topic: string, res: Response): string {
        try {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.flushHeaders();

            const clientId = crypto.randomUUID();

            // Initial handshake
            res.write(`event: connected\ndata: ${JSON.stringify({ clientId, topic })}\n\n`);
            res.on('close', () => this.removeClient(clientId));
            this.clients.set(clientId, { id: clientId, topic, res });

            logService("SSEService", "addClient", LogLevels.INFO, "SSE client connected", { clientId, topic });

            return clientId;
        } catch (error) {
            logService("SSEService", "addClient", LogLevels.ERROR, "Failed to add SSE client", {
                topic,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }

    public removeClient(clientId: string): void {
        const client = this.clients.get(clientId);

        if (!client) {
            logService("SSEService", "removeClient", LogLevels.WARN, "Attempted to remove non-existent SSE client", { clientId });
            return;
        }

        this.clients.delete(clientId);

        logService("SSEService", "removeClient", LogLevels.INFO, "SSE client disconnected", {
            clientId,
            topic: client.topic,
        });
    }

    public broadcastToTopic(topic: string, eventName: string, payload: any): void {
        let formattedData: string;
        try {
            formattedData = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
        } catch (error) {
            logService("SSEService", "broadcastToTopic", LogLevels.ERROR, "Failed to serialize SSE payload", {
                topic,
                eventName,
                error: error instanceof Error ? error.message : String(error),
            });
            return;
        }
        let recipientCount = 0;

        this.clients.forEach((client) => {
            if (client.topic === topic) {
                try {
                    client.res.write(formattedData);
                    recipientCount++;
                } catch (error) {
                    logService("SSEService", "broadcastToTopic", LogLevels.ERROR, "Failed to write to SSE client, removing", {
                        clientId: client.id,
                        topic,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    this.clients.delete(client.id);
                }
            }
        });

        logService("SSEService", "broadcastToTopic", LogLevels.DEBUG, "Broadcasting event to topic", {
            topic,
            eventName,
            recipientCount,
        });
    }

    private sendHeartbeat(): void {
        const clientCount = this.clients.size;

        this.clients.forEach((client) => {
            try {
                client.res.write(`: ping\n\n`);
            } catch (error) {
                logService("SSEService", "sendHeartbeat", LogLevels.ERROR, "Failed to send heartbeat to SSE client, removing", {
                    clientId: client.id,
                    error: error instanceof Error ? error.message : String(error),
                });
                this.clients.delete(client.id);
            }
        });

        logService("SSEService", "sendHeartbeat", LogLevels.DEBUG, "Sending heartbeat to SSE clients", clientCount );
    }
}

export const sseService = SSEService.getInstance();
