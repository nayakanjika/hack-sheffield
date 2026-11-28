// TEMPORARY stand-in, owned by Person 2, replace when theirs lands

import type { LetterRecord, Proposal } from "@/lib/types";

export const fixtures: LetterRecord[] = [
  {
    id: "3f9a1c07b2e4d856",
    createdAt: "2026-11-20T09:14:00.000Z",
    sender: "Sheffield City Council",
    letterType: "council_tax_bill",
    drawer: "money",
    deadline: "2026-12-15",
    language: "en",
    summary:
      "This is your Council Tax bill for the rest of the year. You owe £1,284.60 for Band B, paid in monthly instalments of £128.46. The first payment is due on 15 December. You may get a 25% discount if you live alone.",
    todos: [
      { text: "Pay the first instalment of £128.46", due: "2026-12-15" },
      { text: "Apply for the single person discount if you live alone", due: null },
      { text: "Set up a Direct Debit so you don't miss payments", due: null },
    ],
    forms: ["Single Person Discount application", "Direct Debit mandate"],
    flags: [
      {
        severity: "warning",
        text: "If you miss a payment, you could be asked to pay the whole year's amount at once.",
        quote:
          "If you fail to pay an instalment, you may lose the right to pay by instalments and the full balance will become due.",
        uncertain: false,
      },
    ],
  },
  {
    id: "a17d4e9c03b85f21",
    createdAt: "2026-11-21T15:42:00.000Z",
    sender: "Royal Hallamshire Hospital",
    letterType: "nhs_appointment",
    drawer: "health",
    deadline: "2026-12-03",
    language: "en",
    summary:
      "You have an outpatient appointment at the Royal Hallamshire Hospital, Clinic F, on 3 December at 10:30am. Please bring a list of your current medicines. If you cannot come, phone the booking team to change the date.",
    todos: [
      { text: "Go to Clinic F at 10:30am", due: "2026-12-03" },
      { text: "Bring a list of your current medicines", due: "2026-12-03" },
    ],
    forms: [],
    flags: [
      {
        severity: "info",
        text: "If you miss this appointment without telling them, you may be sent back to your GP.",
        quote:
          "Patients who do not attend without notice may be discharged back to the care of their GP.",
        uncertain: false,
      },
    ],
  },
  {
    id: "5c2e8b0f9d1a7346",
    createdAt: "2026-11-22T08:05:00.000Z",
    sender: "Barclays Bank UK",
    letterType: "overdraft_notice",
    drawer: "money",
    deadline: "2026-12-06",
    language: "en",
    summary:
      "Your current account has gone £212.37 past its arranged overdraft limit. The bank says you must bring the account back within the limit. If you are struggling, they offer free help and may be able to agree a payment plan.",
    todos: [
      { text: "Pay money in to bring the account back within its limit", due: "2026-12-06" },
      { text: "Phone the bank's financial support team if you can't pay", due: null },
    ],
    forms: ["Income and expenditure form"],
    flags: [
      {
        severity: "warning",
        text: "The bank may stop your card payments and could close the account.",
        quote:
          "If the account is not brought within its limit, we may return payments unpaid and take steps to close your account.",
        uncertain: false,
      },
      {
        severity: "warning",
        text: "There might be an extra charge, but the letter is not clear how much it is.",
        quote: "Further charges may apply in line with your account terms.",
        uncertain: true,
      },
    ],
  },
  {
    id: "e84b6d21f0c93a7e",
    createdAt: "2026-11-23T18:30:00.000Z",
    sender: "Kowalski Lettings",
    letterType: "rent_increase",
    drawer: "housing",
    deadline: "2027-01-01",
    language: "pl",
    summary:
      "Your landlord wants to raise your rent from £725 to £790 a month from 1 January. The letter uses a Section 13 notice. If you think the new rent is too high, you can challenge it at a tribunal before the new rent starts.",
    todos: [
      { text: "Decide whether you agree to the new rent of £790", due: null },
      { text: "Apply to the tribunal if you want to challenge it", due: "2027-01-01" },
      { text: "Update your standing order if you accept", due: "2027-01-01" },
    ],
    forms: ["Form 6 – application to First-tier Tribunal"],
    flags: [
      {
        severity: "warning",
        text: "If you do nothing before 1 January, the new rent will apply automatically.",
        quote:
          "Od 1 stycznia 2027 r. czynsz wyniesie 790 GBP miesięcznie, chyba że najemca złoży wniosek do trybunału.",
        uncertain: false,
      },
    ],
  },
  {
    id: "0b7f3a95c6e2d418",
    createdAt: "2026-11-24T11:11:00.000Z",
    sender: "Octopus Energy",
    letterType: "energy_auto_renewal",
    drawer: "other",
    deadline: null,
    language: "en",
    summary:
      "Your fixed energy tariff is ending. Unless you choose a new deal, you will be moved to the standard variable tariff, which may cost more. You can switch tariff or supplier at any time without an exit fee.",
    todos: [
      { text: "Compare tariffs and pick a new deal", due: null },
      { text: "Send a meter reading", due: null },
    ],
    forms: [],
    flags: [
      {
        severity: "info",
        text: "Your bills might go up when you move to the standard tariff.",
        quote:
          "If you do not choose a new tariff, we will move you to our Flexible Octopus tariff.",
        uncertain: false,
      },
    ],
  },
  {
    id: "9d4c1e7a2b6f0853",
    createdAt: "2026-11-25T13:47:00.000Z",
    sender: "County Court Business Centre",
    letterType: "county_court_claim",
    drawer: "legal",
    deadline: "2026-12-09",
    language: "en",
    summary:
      "A company says you owe them £640 and has started a court claim. You have 14 days to reply. You can pay, agree you owe part of it, or say you don't owe it. Free debt advice is available.",
    todos: [
      { text: "Fill in and send the response pack", due: "2026-12-09" },
      { text: "Get free debt advice, for example from Citizens Advice", due: null },
    ],
    forms: ["Response pack (N9)", "Admission form (N9A)", "Defence form (N9B)"],
    flags: [
      {
        severity: "warning",
        text: "If you don't reply in time, the court can make a judgment against you, which can affect your credit rating.",
        quote:
          "If you do not respond within 14 days, the claimant may ask the court to enter judgment against you.",
        uncertain: false,
      },
      {
        severity: "info",
        text: "The extra court fees might be added to the amount, but this is not fully clear.",
        quote: "Court fee and legal representative's costs are shown overleaf.",
        uncertain: true,
      },
    ],
  },
];

export function fakeProposal(): Proposal {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, ...proposal } = fixtures[0];
  return structuredClone(proposal);
}
