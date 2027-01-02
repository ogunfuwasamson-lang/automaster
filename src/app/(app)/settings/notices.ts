// what Google's screen came back with, said once at the top of the settings
export const MAIL_NOTICE: Record<string, [string, "go" | "stop"]> = {
  connected: ["Gmail is connected. Approved emails go out from your address, and schools' replies appear in Messages.", "go"],
  declined: ["You cancelled on Google's screen, so nothing was connected.", "stop"],
  scope: ["Google didn't grant the Gmail permissions. Try again and allow each one.", "stop"],
  expired: ["That link expired. Try again.", "stop"],
  error: ["Couldn't connect Gmail. Try again.", "stop"],
  unavailable: ["Gmail isn't switched on for this app yet.", "stop"],
  down: ["Connecting Gmail isn't working on our side right now. We know, and we're on it. Please try again later.", "stop"],
};

export const CALENDAR_NOTICE: Record<string, [string, "go" | "stop"]> = {
  connected: ["Google Calendar is connected. Your closing dates and school events are being added now.", "go"],
  declined: ["You cancelled on Google's screen, so nothing was connected.", "stop"],
  expired: ["That link expired. Try again.", "stop"],
  error: ["Couldn't connect Google Calendar. Try again.", "stop"],
  unavailable: ["Google Calendar isn't switched on for this app yet.", "stop"],
};
