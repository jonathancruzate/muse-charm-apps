// Sample data — ALL FICTIONAL.
//
// This payload replaces the real mailbox data the original app was
// populated with. Every sender, address, subject, and body below is
// invented; addresses use example.com / example.org only, and the one
// verification code is the clearly fake "000000".
//
// The shape is exactly the `saveRefresh` ingest shape (one item per
// MESSAGE, not per thread). To demo the app, pass
// `SAMPLE_REFRESH_PAYLOAD` to the `saveRefresh` action once and the
// inbox will render these threads, including:
//
// - a cross-mailbox thread: "Quarterly report draft" has one message
//   in Gmail and one in Outlook with the same normalized subject and a
//   shared participant (maya@example.com), so `getInbox` merges them
//   into a single row;
// - a multi-message thread in one mailbox: "Lunch on Thursday?" holds
//   two Gmail messages under one externalThreadId;
// - a sample verification-code email (code 000000).

export const SAMPLE_REFRESH_PAYLOAD = {
  gmailUnreadTotal: 6,
  outlookUnreadTotal: 4,
  outlookUnreadIsFloor: false,
  threads: [
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-flight-001",
      externalMessageId: "sample-gmail-flight-001-msg-1",
      senderName: "Sample Airlines",
      senderEmail: "bookings@sample-airlines.example.com",
      subject: "Your sample flight confirmation — SAMPLE123",
      preview:
        "Sample booking SAMPLE123 is confirmed. This is fictional sample data, not a real reservation.",
      bodyExcerpt:
        "Hello, your sample flight is confirmed.\n\nBooking reference: SAMPLE123 (fictional)\nRoute: Example City (EXA) to Sample Bay (SMB)\n\nThis email is sample data included with the open-source template. No real booking exists.",
      lastAt: "2026-12-06T14:05:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-bank-001",
      externalMessageId: "sample-gmail-bank-001-msg-1",
      senderName: "Harbor Bank",
      senderEmail: "alerts@harbor-bank.example.com",
      subject: "Your sample statement is ready",
      preview:
        "Your November sample statement for account ending 0000 is ready to view. Fictional sample data.",
      bodyExcerpt:
        "Your sample statement is ready.\n\nAccount: Sample Checking ending 0000\nPeriod: November 1–30\n\nHarbor Bank is a fictional bank used only in this template's sample data.",
      lastAt: "2026-12-06T09:30:00.000Z",
      unread: true,
      hasAttachment: true,
      messageCount: 1,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-lunch-001",
      externalMessageId: "sample-gmail-lunch-001-msg-1",
      senderName: "Maya Chen",
      senderEmail: "maya@example.com",
      subject: "Lunch on Thursday?",
      preview:
        "Are you free for lunch on Thursday? There is a new noodle place near the office I want to try.",
      bodyExcerpt:
        "Hi! Are you free for lunch on Thursday? There is a new noodle place near the office I want to try. Around 12:30 works for me.\n\n— Maya (fictional sample sender)",
      lastAt: "2026-12-05T17:12:00.000Z",
      unread: false,
      hasAttachment: false,
      messageCount: 2,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-lunch-001",
      externalMessageId: "sample-gmail-lunch-001-msg-2",
      senderName: "Maya Chen",
      senderEmail: "maya@example.com",
      subject: "Re: Lunch on Thursday?",
      preview:
        "Update: Thursday at 12:30 is booked under my name. See you there!",
      bodyExcerpt:
        "Update: Thursday at 12:30 is booked under my name. See you there!\n\n— Maya (fictional sample sender)",
      lastAt: "2026-12-06T11:48:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 2,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-report-001",
      externalMessageId: "sample-gmail-report-001-msg-1",
      senderName: "Maya Chen",
      senderEmail: "maya@example.com",
      subject: "Quarterly report draft",
      preview:
        "I shared the first draft of the quarterly report. The summary section still needs your numbers.",
      bodyExcerpt:
        "I shared the first draft of the quarterly report. The summary section still needs your numbers — could you add them when you get a chance?\n\nThis thread continues in the other mailbox in the sample data, to demonstrate cross-mailbox threading.\n\n— Maya (fictional sample sender)",
      lastAt: "2026-12-04T15:20:00.000Z",
      unread: false,
      hasAttachment: true,
      messageCount: 1,
    },
    {
      mailbox: "outlook" as const,
      externalThreadId: "sample-outlook-report-001",
      externalMessageId: "sample-outlook-report-001-msg-1",
      senderName: "Alex Rivera",
      senderEmail: "alex@example.org",
      subject: "Re: Quarterly report draft",
      preview:
        "Adding Maya here — I added the missing numbers to the summary section of the draft.",
      bodyExcerpt:
        "Adding Maya Chen <maya@example.com> here — I added the missing numbers to the summary section of the draft Maya shared. Take a look when you can.\n\n— Alex (fictional sample sender)",
      lastAt: "2026-12-05T10:02:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-code-001",
      externalMessageId: "sample-gmail-code-001-msg-1",
      senderName: "Example Auth",
      senderEmail: "no-reply@example.com",
      subject: "Your sample sign-in code: 000000",
      preview:
        "Sample verification code: 000000. This is a fictional sample code in sample data — it does not unlock anything.",
      bodyExcerpt:
        "Your sample verification code is 000000.\n\nThis is a SAMPLE code from the template's fictional sample data. It is not a real sign-in code and does not unlock anything.",
      lastAt: "2026-12-06T13:41:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "outlook" as const,
      externalThreadId: "sample-outlook-library-001",
      externalMessageId: "sample-outlook-library-001-msg-1",
      senderName: "Harbor Library",
      senderEmail: "holds@harbor-library.example.org",
      subject: "A sample book on hold is ready for pickup",
      preview:
        "The sample book you requested is ready at the front desk. Fictional sample data.",
      bodyExcerpt:
        "Good news: the sample book you requested is ready for pickup at the front desk.\n\nHarbor Library is fictional; this is sample data only.",
      lastAt: "2026-12-05T08:15:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-gazette-001",
      externalMessageId: "sample-gmail-gazette-001-msg-1",
      senderName: "The Sample Gazette",
      senderEmail: "newsletter@sample-gazette.example.com",
      subject: "This week in samples: five fictional stories",
      preview:
        "Your weekly sample digest: five invented stories, zero real news. Sample data only.",
      bodyExcerpt:
        "Welcome to The Sample Gazette, a fictional newsletter.\n\n1. A fictional library extends its hours.\n2. An invented festival announces invented dates.\n\nAll stories are sample content for this template.",
      lastAt: "2026-12-03T07:00:00.000Z",
      unread: false,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "outlook" as const,
      externalThreadId: "sample-outlook-receipt-001",
      externalMessageId: "sample-outlook-receipt-001-msg-1",
      senderName: "Jordan Lee",
      senderEmail: "jordan@example.org",
      subject: "Sample receipt for your notes subscription",
      preview:
        "Thanks for subscribing to Sample Notes. This sample receipt totals $0.00 — no real charge.",
      bodyExcerpt:
        "Sample receipt\n\nItem: Sample Notes (fictional subscription)\nTotal: $0.00\n\nNo real payment happened; this is template sample data.\n\n— Jordan (fictional sample sender)",
      lastAt: "2026-12-04T19:26:00.000Z",
      unread: false,
      hasAttachment: true,
      messageCount: 1,
    },
    {
      mailbox: "gmail" as const,
      externalThreadId: "sample-gmail-walk-001",
      externalMessageId: "sample-gmail-walk-001-msg-1",
      senderName: "Priya Nair",
      senderEmail: "priya@example.com",
      subject: "Photo walk on Saturday morning?",
      preview:
        "A few of us are doing a photo walk on Saturday around 9. Want to join?",
      bodyExcerpt:
        "A few of us are doing a photo walk on Saturday around 9, starting at the sample pier. Want to join?\n\n— Priya (fictional sample sender)",
      lastAt: "2026-12-05T21:09:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
    {
      mailbox: "outlook" as const,
      externalThreadId: "sample-outlook-grocer-001",
      externalMessageId: "sample-outlook-grocer-001-msg-1",
      senderName: "Sample Grocer",
      senderEmail: "orders@sample-grocer.example.com",
      subject: "Your sample delivery is scheduled",
      preview:
        "Your fictional grocery delivery is scheduled for tomorrow between 5 and 6 PM. Sample data only.",
      bodyExcerpt:
        "Your sample delivery is scheduled for tomorrow between 5 and 6 PM.\n\nSample Grocer is fictional and no delivery exists; this is template sample data.",
      lastAt: "2026-12-06T08:03:00.000Z",
      unread: true,
      hasAttachment: false,
      messageCount: 1,
    },
  ],
};
