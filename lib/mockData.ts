import "server-only";
import type { Item } from "./items";

// Server-side seed for the demo: one user's letters. Realistic but invented: no real people,
// addresses or reference numbers. Ids are opaque ("itm_05"), so an id never hints at the letter.
// Urgent items are shared with the carer by default; a few others are shared by the user's choice.

/** Today plus `days`, as "YYYY-MM-DD" (so the demo always has items due soon and overdue). */
function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// At least 2 per category, so every sidebar filter has something to show.
export function seedItems(): Item[] {
  return [
    // Money
    {
      id: "itm_01",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "Bill due",
      title: "Council tax reminder",
      category: "money",
      summaryWords: ["council tax", "missed payment", "£186.40"],
      deadline: inDays(5),
      description:
        "Riverside City Council says your November council tax payment of £186.40 was missed. Pay by the deadline to keep paying monthly. If you don't, you may have to pay the rest of the year's bill at once.",
    },
    {
      id: "itm_02",
      status: "todo",
      sharedWithCarer: false,
      title: "Energy bill",
      category: "money",
      summaryWords: ["electricity", "direct debit", "meter reading"],
      deadline: inDays(12),
      description:
        "Brightwater Energy has sent your quarterly bill. Your direct debit will go up to £78 a month. Send a meter reading so the next bill is based on what you really used, not an estimate.",
    },
    {
      id: "itm_03",
      status: "todo",
      sharedWithCarer: false,
      title: "Water bill",
      category: "money",
      summaryWords: ["water", "yearly bill", "payment plan"],
      deadline: inDays(26),
      description:
        "Valley Water has sent this year's bill of £412. You can pay in one go or set up 10 monthly payments. Ask about their support scheme if you're on a low income.",
    },
    // Housing
    {
      id: "itm_04",
      status: "todo",
      sharedWithCarer: false,
      title: "Tenancy renewal",
      category: "housing",
      summaryWords: ["tenancy", "rent change", "sign and return"],
      deadline: inDays(21),
      description:
        "Northgate Housing Association is offering a new 12-month tenancy. Rent goes up by £14 a month from the start date. Sign and return the agreement, or contact them if you want to talk about the new rent.",
    },
    {
      id: "itm_05",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "Engineer visit",
      title: "Boiler repair visit",
      category: "housing",
      urgent: true,
      summaryWords: ["repair", "engineer visit", "8am to 1pm"],
      deadline: inDays(3),
      description:
        "An engineer will come to repair your boiler between 8am and 1pm. Make sure someone over 18 is at home and the boiler cupboard is clear.",
    },
    {
      id: "itm_06",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "Safety check visit",
      title: "Gas safety check",
      category: "housing",
      summaryWords: ["gas safety", "yearly check", "access needed"],
      deadline: inDays(-1),
      description:
        "Your landlord needs to do the yearly gas safety check. The visit was due yesterday. Call to book a new time: the law says the check must be done every year.",
    },
    // Health
    {
      id: "itm_07",
      status: "todo",
      sharedWithCarer: false,
      title: "GP appointment",
      category: "health",
      summaryWords: ["appointment", "blood test", "bring ID"],
      deadline: inDays(9),
      description:
        "Valley General Practice has booked you a blood test at 10:20am. Don't eat for 8 hours before. Bring photo ID and a list of any medicines you take. Call to rearrange if you can't make it.",
    },
    {
      id: "itm_08",
      status: "todo",
      sharedWithCarer: true,
      title: "Dentist check-up",
      category: "health",
      summaryWords: ["dentist", "check-up", "confirm by text"],
      deadline: inDays(16),
      description:
        "Northgate Dental reminds you about your 6-month check-up at 2:40pm. Reply YES to the text to confirm, or call them to change the time.",
    },
    {
      id: "itm_09",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "Pharmacy call",
      title: "Prescription review",
      category: "health",
      summaryWords: ["medicine review", "pharmacist", "phone call"],
      deadline: inDays(2),
      description:
        "Your pharmacist would like a short phone call to review your repeat prescription before it is renewed. Have your medicines in front of you when they call.",
    },
    // Work
    {
      id: "itm_10",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "Upload documents",
      title: "Universal Credit review",
      category: "work",
      urgent: true,
      summaryWords: ["review", "upload payslips", "journal"],
      deadline: inDays(1),
      description:
        "You've been asked to upload your last two payslips to your online journal. If you don't, your payment may be delayed. Ask your work coach if you need help uploading them.",
    },
    {
      id: "itm_11",
      status: "done",
      sharedWithCarer: false,
      title: "P60 end-of-year form",
      category: "work",
      summaryWords: ["tax", "P60", "keep safe"],
      deadline: inDays(40),
      description:
        "Your employer has sent your P60, which shows your pay and tax for the year. You don't need to send it anywhere, but keep it safe: you may need it to claim tax back or apply for a loan.",
    },
    // Education
    {
      id: "itm_12",
      status: "todo",
      sharedWithCarer: true,
      carerSummary: "School form",
      title: "School trip consent",
      category: "education",
      summaryWords: ["school trip", "consent form", "£12"],
      deadline: inDays(4),
      description:
        "Riverside Primary is taking Year 4 to the science museum. Sign the consent form and pay £12 by the deadline. Ask the school office if the cost is a problem: help is available.",
    },
    {
      id: "itm_13",
      status: "todo",
      sharedWithCarer: false,
      title: "College enrolment",
      category: "education",
      summaryWords: ["enrolment", "evening course", "bring ID"],
      deadline: inDays(18),
      description:
        "Valley College has a place for you on the evening English course. Enrol online or in person, and bring photo ID and proof of address. The course is free if you're on certain benefits.",
    },
    // Admin & Legal
    {
      id: "itm_14",
      status: "todo",
      sharedWithCarer: false,
      title: "Parking charge notice",
      category: "admin",
      summaryWords: ["parking", "£60 if paid early", "appeal"],
      deadline: inDays(-2),
      description:
        "ParkSafe Enforcement Ltd says your car overstayed in a retail car park. The charge is £100, cut to £60 if paid within 14 days. You can appeal if you think the charge is wrong, for example if the signs weren't clear.",
    },
    {
      id: "itm_15",
      status: "done",
      sharedWithCarer: false,
      title: "Electoral register check",
      category: "admin",
      summaryWords: ["voting", "check details", "reply online"],
      deadline: inDays(30),
      description:
        "The Electoral Registration Office asks you to check who lives at your address. If nothing has changed you don't need to do anything. If someone has moved in or out, reply online.",
    },
    {
      id: "itm_16",
      status: "todo",
      sharedWithCarer: false,
      title: "Passport renewal",
      category: "admin",
      summaryWords: ["passport", "renew online", "new photo"],
      deadline: inDays(60),
      description:
        "Your passport expires soon. Renew it online with a new digital photo. It can take up to 3 weeks, so don't leave it until just before you travel.",
    },
  ];
}
