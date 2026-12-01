import {sseService} from "./SSEService.js";
import {supabaseClient} from "../../config/databaseConnection.js";
import {realtimeSubscriptions} from "../../config/realtimeSubscriptions.js";
import {LogLevels, logService} from "../../utils/logger.js";


export class RealtimeService {
    private readonly initializedChannels = new Set<string>();

    public init(): void {
        logService("RealtimeService", "init", LogLevels.INFO, "Initializing realtime subscriptions", {
            count: realtimeSubscriptions.length,
        });

        realtimeSubscriptions.forEach((sub) => {
            if (this.initializedChannels.has(sub.channelName)) return;

            logService("RealtimeService", "init", LogLevels.INFO, "Subscribing to channel", {
                channelName: sub.channelName,
                table: sub.table,
                eventName: sub.eventName,
            });

            try {
                supabaseClient
                    .channel(sub.channelName)
                    .on(
                        'postgres_changes',
                        { event: '*', schema: 'public', table: sub.table },
                        (payload) => {
                            try {
                                const topic = sub.getTopic(payload);
                                const data = sub.extractData(payload);

                                logService("RealtimeService", "init", LogLevels.DEBUG, "Realtime event received, broadcasting", {
                                    topic,
                                    eventName: sub.eventName,
                                });

                                sseService.broadcastToTopic(topic, sub.eventName, data);
                            } catch (error) {
                                logService("RealtimeService", "init", LogLevels.ERROR, "Error processing realtime event", {
                                    channelName: sub.channelName,
                                    error: error instanceof Error ? error.message : String(error),
                                });
                            }
                        }
                    )
                    .subscribe((status, error) => {
                        if (status === "SUBSCRIBED") {
                            logService("RealtimeService", "init", LogLevels.INFO, "Successfully subscribed to channel", {
                                channelName: sub.channelName,
                            });
                        } else if (status === "CHANNEL_ERROR") {
                            logService("RealtimeService", "init", LogLevels.ERROR, "Channel error on subscription", {
                                channelName: sub.channelName,
                                error: error?.message ?? "Unknown channel error",
                            });
                        } else if (status === "TIMED_OUT") {
                            logService("RealtimeService", "init", LogLevels.WARN, "Subscription timed out", {
                                channelName: sub.channelName,
                            });
                        } else if (status === "CLOSED") {
                            logService("RealtimeService", "init", LogLevels.WARN, "Subscription channel closed", {
                                channelName: sub.channelName,
                            });
                        }
                    });
                this.initializedChannels.add(sub.channelName);
            } catch (error) {
                logService("RealtimeService", "init", LogLevels.ERROR, "Failed to set up realtime subscription", {
                    channelName: sub.channelName,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        });
    }
}

export const realtimeService = new RealtimeService();
