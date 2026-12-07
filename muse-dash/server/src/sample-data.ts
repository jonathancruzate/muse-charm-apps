// Fictional sample payload for the Muse Dash template.
//
// All names, items, and agenda entries below are invented for demonstration.
// `getState` returns this payload when no real payload has been stored yet,
// so the template renders meaningfully out of the box. Replace it with your
// own data, or push a real payload through the `replaceDashData` action.
//
// Shape: profile + groups[] (area -> items[]) + agenda { today, upcoming }
// + basics[] + crossword + modules[]. Item status is one of:
// "needs_you" | "working" | "watching" | "waiting".
// Item `thumb` is an optional path like "assets/placeholder.png"; the client
// resolves it against its bundled assets (the placeholder in this template).

export const SAMPLE_DASH_PAYLOAD = {
  profile: {
    name: "Alex Rivera",
    dateLabel: "Monday, January 12",
    updatedAt: "Jan 12, 9:00 AM",
  },
  groups: [
    {
      area: "Money",
      tone: "",
      items: [
        {
          headline: "Review utility bill",
          summary: "This month's utility bill is higher than usual. Check the breakdown before paying.",
          details: "Sample detail: compare against last month and confirm the meter reading.",
          status: "needs_you",
          date: "Jan 12",
        },
        {
          headline: "Summarizing this week's receipts",
          summary: "Your agent is categorizing this week's receipts.",
          details: "",
          status: "working",
          date: "Jan 12",
        },
      ],
    },
    {
      area: "Health",
      tone: "",
      items: [
        {
          headline: "Book dentist appointment",
          summary: "Your six-month checkup is due. Pick a morning slot that suits you.",
          details: "Sample detail: your agent can call the office once you choose a day.",
          status: "needs_you",
          date: "Jan 13",
        },
        {
          headline: "Waiting for lab results portal update",
          summary: "Results are expected in the patient portal this week.",
          details: "",
          status: "waiting",
          date: "",
        },
      ],
    },
    {
      area: "Home",
      tone: "",
      items: [
        {
          headline: "Approve grocery list for Saturday",
          summary: "The draft grocery list is ready for your review.",
          details: "Sample detail: 12 items, mostly pantry staples and fresh produce.",
          status: "needs_you",
          date: "Jan 12",
        },
        {
          headline: "Monitoring package delivery",
          summary: "A package is out for delivery today.",
          details: "",
          status: "watching",
          date: "",
          thumb: "assets/placeholder.png",
          thumbAlt: "Placeholder image",
        },
        {
          headline: "Waiting on landlord reply about sink",
          summary: "A message about the kitchen sink was sent yesterday.",
          details: "",
          status: "waiting",
          date: "",
        },
      ],
    },
    {
      area: "Family",
      tone: "",
      items: [
        {
          headline: "Organizing photo album",
          summary: "Your agent is sorting last month's photos into a shared album.",
          details: "",
          status: "working",
          date: "",
          thumb: "assets/placeholder.png",
          thumbAlt: "Placeholder image",
        },
      ],
    },
    {
      area: "Travel",
      tone: "",
      items: [
        {
          headline: "Renew passport photos",
          summary: "Your passport photos expire soon. Book a photo appointment or upload a new photo.",
          details: "Sample detail: check your document's expiry date before booking travel.",
          status: "needs_you",
          date: "Jan 20",
        },
        {
          headline: "Watching for flight price drop",
          summary: "Your agent is watching fares for a spring weekend trip.",
          details: "",
          status: "watching",
          date: "",
        },
        {
          headline: "Drafting packing list",
          summary: "A first packing list for the weekend trip is in progress.",
          details: "",
          status: "working",
          date: "",
        },
      ],
    },
    {
      area: "Accounts",
      tone: "",
      items: [
        {
          headline: "Tracking library book due date",
          summary: "A borrowed book is due back next week.",
          details: "",
          status: "watching",
          date: "Jan 19",
        },
      ],
    },
  ],
  agenda: {
    today: [
      { time: "9:00 AM", title: "Team check-in", detail: "" },
      { time: "12:30 PM", title: "Lunch with a friend", detail: "" },
      { time: "3:00 PM", title: "Errands downtown", detail: "" },
      { time: "5:30 PM", title: "Walk in the park", detail: "" },
    ],
    upcoming: [
      { time: "10:00 AM", title: "Dentist consultation", detail: "Sample upcoming item", date: "Tomorrow" },
      { time: "6:00 PM", title: "Community class", detail: "", date: "Friday" },
    ],
  },
  basics: [
    "Weather: mild and sunny today",
    "Commute: normal service on your usual route",
    "Reminders: water the plants",
    "Focus: one big task this morning",
    "Wind-down: reading time tonight",
  ],
  crossword: {
    grid: ["STAR", "TAPE", "APES", "REST"],
    across: ["Night-sky light", "Sticky strip", "Zoo primates", "Take a break"],
    down: ["Ocean motion", "Fruit snack", "Colorful bird", "Fix firmly"],
  },
  modules: [
    {
      type: "insight",
      title: "Your week at a glance",
      summary: "Four items need you, and your agent is already working on three more.",
      details: "Sample module: replace with insights generated from your own data.",
      metrics: [
        { label: "Open items", value: "12" },
        { label: "Needs you", value: "4" },
      ],
      source: "Sample data",
      updatedAt: "Jan 12, 9:00 AM",
    },
    {
      type: "insight",
      title: "Travel watch",
      summary: "Fares for your spring trip are being watched daily.",
      details: "",
      source: "Sample data",
      updatedAt: "Jan 12, 9:00 AM",
    },
    {
      type: "score",
      title: "Sample game score",
      summary: "A placeholder score module.",
      details: "",
      teams: [
        { name: "Home Team", score: "3" },
        { name: "Visitors", score: "2" },
      ],
      source: "Sample data",
      updatedAt: "Jan 12, 9:00 AM",
    },
  ],
} as const;
