export interface PushMessage {
  // The push token of a device.
  to: string;
  title: string;
  body: string;
}

// An accepted message is on its way to Apple or Google. Whether it arrived is not known yet.
export type PushResult = { isAccepted: true } | { isAccepted: false; reason: string };

export interface PushSender {
  // Returns one result for each message, in the same order. Fails when none of them was accepted
  // because the service could not be reached or refused the request as a whole.
  send(messages: PushMessage[]): Promise<PushResult[]>;
}
