// Fake data so everyone can build before the real pipeline exists.
// All senders, names and reference numbers are made up.
import type { LetterRecord, Proposal } from "./types";

export const fixtureLetters: LetterRecord[] = [
  {
    id: "a1b2c3d4e5f60718",
    createdAt: "2026-11-20T10:15:00.000Z",
    sender: "Riverside City Council",
    letterType: "Council tax reminder",
    summary:
      "You owe £186.40 in council tax. You missed your November payment. Pay by 7 December to keep paying monthly. If you don't, you may have to pay the whole year's bill at once.",
    todos: [
      { text: "Pay £186.40 council tax", due: "2026-12-07", quote: "Please pay £186.40 by 7 December 2026." },
      { text: "Call the council if you can't pay", due: null, quote: "If you are having difficulty paying, contact us on the number above." },
    ],
    forms: [],
    flags: [
      {
        kind: "warning",
        text: "If you miss this date, you may lose the right to pay in monthly amounts.",
        quote: "If payment is not received you will lose the right to pay by instalments.",
      },
    ],
    drawer: "money",
    deadline: "2026-12-07",
    language: "en",
    readingLevel: "simple",
  },
  {
    id: "0f1e2d3c4b5a6978",
    createdAt: "2026-11-18T08:40:00.000Z",
    sender: "Northgate Housing Association",
    letterType: "Rent increase notice",
    summary:
      "Your rent is going up from £104.50 to £109.20 a week. The new rent starts on 5 January. You don't need to reply. If you get Universal Credit, tell them about the new amount.",
    todos: [
      { text: "Tell Universal Credit about your new rent", due: "2027-01-05", quote: "Please update any benefit claims with your new rent." },
    ],
    forms: [],
    flags: [
      {
        kind: "info",
        text: "The new rent starts on 5 January.",
        quote: "Your new weekly rent of £109.20 will apply from 5 January.",
      },
    ],
    drawer: "housing",
    deadline: "2027-01-05",
    language: "en",
    readingLevel: "simple",
  },
  {
    id: "9a8b7c6d5e4f3021",
    createdAt: "2026-11-22T14:05:00.000Z",
    sender: "Valley General Hospital",
    letterType: "Appointment letter",
    summary:
      "You have an eye clinic appointment on 15 December at 10:30. Go to Outpatients B, Level 2. Bring your glasses and a list of your medicines. Don't drive there, because they may put drops in your eyes.",
    todos: [
      { text: "Go to eye clinic appointment", due: "2026-12-15", quote: "Appointment: Monday 15 December 2026, 10:30am, Outpatients B, Level 2." },
      { text: "Bring your glasses and a list of your medicines", due: "2026-12-15", quote: "Please bring your glasses and a list of current medication." },
    ],
    forms: [
      { name: "Health questionnaire", action: "fill", due: "2026-12-15", quote: "Please complete the enclosed questionnaire and bring it with you." },
    ],
    flags: [
      {
        kind: "warning",
        text: "Don't drive to the appointment. Your eyes may be blurry afterwards.",
        quote: "You should not drive to this appointment as drops may affect your vision.",
      },
    ],
    drawer: "health",
    deadline: "2026-12-15",
    language: "en",
    readingLevel: "simple",
  },
  {
    id: "1122334455667788",
    createdAt: "2026-11-25T09:00:00.000Z",
    sender: "ParkSafe Enforcement Ltd",
    letterType: "Parking charge notice",
    summary:
      "A company says you parked too long at Market Street car park on 3 November. They want £60, or £100 after 14 days. You can appeal. This is a private company, not the police.",
    todos: [
      { text: "Decide whether to pay or appeal", due: "2026-12-09", quote: "The charge is reduced to £60 if paid within 14 days." },
    ],
    forms: [
      { name: "Appeal form", action: "fill-and-sign", due: "2026-12-23", quote: "To appeal, complete and sign the form overleaf within 28 days." },
    ],
    flags: [
      {
        kind: "warning",
        text: "The amount goes up from £60 to £100 after 14 days.",
        quote: "The charge is reduced to £60 if paid within 14 days.",
      },
      {
        kind: "warning",
        text: "The letter may mean court action if you ignore it.",
        quote: "Failure to pay may result in further recovery action.",
        uncertain: true,
      },
    ],
    drawer: "legal",
    deadline: "2026-12-09",
    language: "en",
    readingLevel: "simple",
  },
  {
    id: "deadbeefcafe0042",
    createdAt: "2026-11-10T16:20:00.000Z",
    sender: "Brightwater Energy",
    letterType: "Annual energy statement",
    summary:
      "This is your yearly energy statement. You used about £1,240 of gas and electricity this year. You may save money on a different tariff. You don't need to do anything.",
    todos: [],
    forms: [],
    flags: [],
    drawer: "money",
    deadline: null,
    language: "en",
    readingLevel: "standard",
  },
  {
    id: "5566778899aabbcc",
    createdAt: "2026-11-26T11:45:00.000Z",
    sender: "Electoral Registration Office",
    letterType: "Household enquiry form",
    summary:
      "The council needs to check who lives at your address and can vote. Check the names on the form. Sign and send it back by 12 December, or do it online.",
    todos: [
      { text: "Check the names on the form", due: "2026-12-12", quote: "Please check the details below are correct." },
    ],
    forms: [
      { name: "Household enquiry form", action: "sign", due: "2026-12-12", quote: "Sign and return this form by 12 December 2026." },
    ],
    flags: [
      {
        kind: "warning",
        text: "You can be fined if you don't reply.",
        quote: "If you do not respond you may be fined £1,000.",
      },
    ],
    drawer: "other",
    deadline: "2026-12-12",
    language: "en",
    readingLevel: "simple",
  },
];

/** What /api/scan returns until the Mastra workflow is wired in. */
export const fixtureProposal: Proposal = (() => {
  const { id: _id, createdAt: _createdAt, ...proposal } = fixtureLetters[0];
  return proposal;
})();
