// Conversation snapshot for Messages (Charm App).
//
// SAMPLE DATA: every conversation below is fictional. Names, message
// previews, group chats, and drafts were invented for this template
// and do not describe any real person or real message.
//
// In a real deployment this file is a build-time snapshot: generate
// it from your own conversation source (see README, "Adapting this
// template"), keep exactly one entry per contact or group chat, and
// let convUtils.ts sort the list newest-first by `lastLabel`.

export interface Conversation {
  name: string;
  rel: string;
  kind: string | null;
  color: string;
  channels: string[];
  lastLabel: string;
  what: string;
  draftLabel: string;
  draft: string;
  priority?: boolean;
  isGroup: boolean;
}

export const CONVERSATIONS: Conversation[] = [
  {
    name: "Weekend Hikers",
    rel: "Group chat, Messenger",
    kind: null,
    color: "#363f72",
    channels: ["Messenger"],
    lastLabel: "Dec 5, 9:36 PM ET",
    what: "Sample group thread about Saturday's trail plan. The latest message asks who can bring the extra water bottles, and two people reacted with a thumbs-up.",
    draftLabel: "Draft reply",
    draft: "I can bring the extra water bottles. See you at the trailhead at 9!",
    isGroup: true,
  },
  {
    name: "Maya Chen",
    rel: "Friend",
    kind: "Needs a reply",
    color: "#175cd3",
    channels: ["SMS and RCS"],
    lastLabel: "Dec 5, 7:54 PM ET",
    what: "Her latest text, on Dec 5, says: “Are we still on for coffee tomorrow? I found that little bakery you mentioned.”",
    draftLabel: "Draft reply",
    draft: "Yes, still on for coffee tomorrow. That bakery sounds perfect, let's meet there at 10.",
    priority: true,
    isGroup: false,
  },
  {
    name: "Diego Alvarez",
    rel: "Coworker",
    kind: "Acknowledgment",
    color: "#027a48",
    channels: ["WhatsApp"],
    lastLabel: "Dec 5, 6:06 PM ET",
    what: "He shared a photo of the sample project board on WhatsApp and wrote: “Updated the timeline, take a look when you can.”",
    draftLabel: "Draft reply",
    draft: "Thanks for sharing, Diego. I'll take a look at the updated timeline tonight.",
    isGroup: false,
  },
  {
    name: "Priya Nair",
    rel: "Friend",
    kind: "Needs a reply",
    color: "#6941c6",
    channels: ["Messenger"],
    lastLabel: "Dec 5, 10:05 AM ET",
    what: "Her latest message asks which weekend works for a sample book swap: “I have three paperbacks for you. Is the 14th or the 21st better?”",
    draftLabel: "Draft reply",
    draft: "The 14th works better for me. I'll bring a couple of paperbacks to swap too.",
    priority: true,
    isGroup: false,
  },
  {
    name: "Sofia Park",
    rel: "Neighbor",
    kind: "Acknowledgment",
    color: "#b42318",
    channels: ["SMS and RCS"],
    lastLabel: "Dec 4, 8:54 AM ET",
    what: "She texted that a sample package was left by the front desk and that she moved it inside the lobby for safekeeping.",
    draftLabel: "Draft reply",
    draft: "Thanks so much for grabbing that, Sofia. I'll pick it up this evening.",
    isGroup: false,
  },
  {
    name: "Book Club Crew",
    rel: "Group chat, WhatsApp",
    kind: null,
    color: "#1849a9",
    channels: ["WhatsApp"],
    lastLabel: "Dec 4, 12:04 PM ET",
    what: "Sample group thread picking next month's book. The latest message is a poll with two fiction titles tied at three votes each.",
    draftLabel: "Draft reply",
    draft: "Voting for the second title, it has been on my list for ages.",
    isGroup: true,
  },
  {
    name: "Tom Becker",
    rel: "SMS thread",
    kind: "Acknowledgment",
    color: "#dc6803",
    channels: ["SMS and RCS"],
    lastLabel: "Dec 3, 7:55 PM ET",
    what: "His latest text confirms a sample appointment reminder and asks to reschedule the usual weekend bike ride to Sunday.",
    draftLabel: "Draft reply",
    draft: "Sunday works for the bike ride. Same meeting spot as last time?",
    isGroup: false,
  },
  {
    name: "Lena Ortiz",
    rel: "Friend",
    kind: "Worth a look",
    color: "#0f766e",
    channels: ["Snapchat"],
    lastLabel: "Dec 2, 7:25 PM ET",
    what: "She sent a short sample Snap of a new cafe opening downtown, captioned: “We have to try this place.”",
    draftLabel: "Draft reply",
    draft: "That cafe looks great. Let's try it next week.",
    isGroup: false,
  },
  {
    name: "Alex Rivera",
    rel: "Google Voice",
    kind: "Callback",
    color: "#5f6368",
    channels: ["Google Voice"],
    lastLabel: "Dec 1, 9:38 PM ET",
    what: "Sample voicemail transcript: “Hi, calling about the community garden plot sign-ups. Call me back when you get a chance.”",
    draftLabel: "Next step",
    draft: "No message draft: this one needs a callback about the sample garden plot sign-ups.",
    isGroup: false,
  },
  {
    name: "Noah Kim",
    rel: "Reddit reply",
    kind: "Reddit question",
    color: "#d93a00",
    channels: ["Reddit"],
    lastLabel: "Nov 30, 2:34 PM ET",
    what: "Sample reply on a hobby forum post: “What trail app do you use for offline maps? Planning a trip next month.”",
    draftLabel: "Reply plan",
    draft: "Reply with the two sample offline-map options and a note on which one worked better on the last trip.",
    isGroup: false,
  },
];
