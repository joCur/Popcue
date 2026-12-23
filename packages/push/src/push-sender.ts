export interface PushMessage {
  // The push token of a device.
  to: string;
  title: string;
  body: string;
  // What the app gets when somebody opens the notification.
  data?: object;
  // On the device, a message takes the place of an earlier one with the same id.
  id?: string;
  // A device that cannot be reached before does not get the message any more.
  expiresAt?: Date;
}

export interface PushFailure {
  // False once the device takes no messages any more, for example because the app was deleted from it.
  isRegistered: boolean;
  reason: string;
}

// An accepted message is on its way to Apple or Google. Its ticket leads to the report.
export type PushResult =
  { isAccepted: true; ticketId: string } | ({ isAccepted: false } & PushFailure);

// Says whether Apple or Google took the message. Nobody learns whether the device has shown it.
export type PushReport = { isDelivered: true } | ({ isDelivered: false } & PushFailure);

export interface PushSender {
  // Returns one result for each message, in the same order, also when the service cannot be reached.
  send(messages: PushMessage[]): Promise<PushResult[]>;
  // Returns the reports by ticket. Those that the service does not have yet or no longer are missing.
  // Fails when the service cannot be reached.
  fetchReports(ticketIds: string[]): Promise<Map<string, PushReport>>;
}
