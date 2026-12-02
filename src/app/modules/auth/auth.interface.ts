export type TSendContactEmail = {
  userName: string;
  userEmail: string;
  message: string;
  // ignored by the server (recipient is fixed); kept optional for old clients
  sendToEmail?: string;
};
