interface ReceivedMessage {
  to: string;
  title: string;
  body: string;
  data?: object;
  collapseId?: string;
  expiration?: number;
}

const maxMessages = 100;

function errorFor(to: string, error: string) {
  return {
    status: "error",
    message: `"${to}" is not a registered push notification recipient or it is associated with a project that does not exist.`,
    details: { error, expoPushToken: to },
  };
}

// Takes the place of Expo Push. It accepts every message, except those to the refused tokens, and
// has a report about it at once.
export function createExpoStandIn({ refusedTokens = [] }: { refusedTokens?: string[] } = {}) {
  const received: ReceivedMessage[] = [];
  // By push token, the code of the error that the reports about its messages name.
  const reportedErrors = new Map<string, string>();
  const tokensByTicket = new Map<string, string>();
  let isAvailable = true;

  const send = (messages: ReceivedMessage[]) => {
    if (messages.length > maxMessages) {
      return Response.json({ errors: [{ code: "PUSH_TOO_MANY_NOTIFICATIONS" }] }, { status: 400 });
    }
    received.push(...messages);
    return Response.json({
      data: messages.map(({ to }) => {
        if (refusedTokens.includes(to)) {
          return errorFor(to, "DeviceNotRegistered");
        }
        const id = crypto.randomUUID();
        tokensByTicket.set(id, to);
        return { status: "ok", id };
      }),
    });
  };
  const readReports = ({ ids }: { ids: string[] }) =>
    Response.json({
      data: Object.fromEntries(
        ids.flatMap((id) => {
          const to = tokensByTicket.get(id);
          const error = to && reportedErrors.get(to);
          return to ? [[id, error ? errorFor(to, error) : { status: "ok" }]] : [];
        }),
      ),
    });

  const fetch: typeof globalThis.fetch = async (input, init) => {
    if (!isAvailable) {
      return new Response(null, { status: 503 });
    }
    const body = JSON.parse(String(init?.body));
    switch (String(input)) {
      case "https://exp.host/--/api/v2/push/send":
        return send(body);
      case "https://exp.host/--/api/v2/push/getReceipts":
        return readReports(body);
      default:
        throw new Error(`Expo Push has no address ${input}`);
    }
  };
  return {
    fetch,
    received,
    reportedErrors,
    setAvailable: (value: boolean) => {
      isAvailable = value;
    },
  };
}
