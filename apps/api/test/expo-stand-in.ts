interface ReceivedMessage {
  to: string;
  title: string;
  body: string;
}

// Takes the place of Expo Push. It accepts every message, except those to the refused tokens.
export function createExpoStandIn({ refusedTokens = [] }: { refusedTokens?: string[] } = {}) {
  const received: ReceivedMessage[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    if (String(input) !== "https://exp.host/--/api/v2/push/send") {
      throw new Error(`Expo Push has no address ${input}`);
    }
    const messages: ReceivedMessage[] = JSON.parse(String(init?.body));
    received.push(...messages);
    return Response.json({
      data: messages.map(({ to }) =>
        refusedTokens.includes(to)
          ? {
              status: "error",
              message: `"${to}" is not a registered push notification recipient or it is associated with a project that does not exist.`,
              details: { error: "DeviceNotRegistered", expoPushToken: to },
            }
          : { status: "ok", id: crypto.randomUUID() },
      ),
    });
  };
  return { fetch, received };
}
