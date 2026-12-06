/** Marketing content for launch areas and their category pages. */

export type Category = {
  slug: string;
  title: string;
  heading: string;
  description: string;
  intro: string;
  points: string[];
  /** Pre-fills the request form. */
  kind: "meal" | "activity" | "either";
};

export type Area = {
  slug: string;
  name: string;
  heading: string;
  description: string;
  intro: string;
  neighborhoods: string[];
  categories: Category[];
};

export const AREAS: Area[] = [
  {
    slug: "portland",
    name: "Portland",
    heading: "Group dinners, parties and team outings in the Portland area",
    description:
      "Planning a group event in Portland, Beaverton, Hillsboro or the west-side suburbs? Post it once and local restaurants and venues send you offers.",
    intro:
      "Tell us the date, the group size and what matters. Restaurants, breweries and activity venues across Portland and the west side reply with real offers: a date they can do, what's included and what it costs.",
    neighborhoods: ["Downtown Portland", "Pearl District", "Inner Southeast", "Beaverton", "Hillsboro", "Tigard", "Lake Oswego", "Bethany and Cedar Mill"],
    categories: [
      {
        slug: "group-dining",
        title: "Group dining in Portland",
        heading: "Group dining in Portland, without the phone tag",
        description: "Find a Portland-area restaurant for 8 to 80 guests. Post your group dinner once and compare offers with clear totals.",
        intro:
          "Booking a table for twelve usually means calling five restaurants and waiting for callbacks. Post your dinner once and restaurants that can actually seat your group reply with a date, a menu approach and a price.",
        points: [
          "Birthday, graduation, rehearsal and reunion dinners",
          "One long table, tables together or a private room",
          "Family-style, set menu or order-from-the-menu options",
          "Totals that show the minimum spend, service charge and deposit",
        ],
        kind: "meal",
      },
      {
        slug: "private-dining",
        title: "Private dining rooms in Portland",
        heading: "Private dining rooms in Portland and the west side",
        description: "Compare private and semi-private dining rooms around Portland. Venues reply with room minimums, menus and real availability.",
        intro:
          "Private rooms come with minimum spends, room fees and deposits that are hard to compare. Ask once, mark the private room as a must-have, and every offer shows the committed minimum and what's due to hold the date.",
        points: [
          "Private and semi-private rooms for 10 to 60 guests",
          "Food and drink minimums shown next to your budget",
          "AV, accessibility and outside-cake policies confirmed by the venue",
          "Cancellation terms shown before you accept",
        ],
        kind: "meal",
      },
      {
        slug: "team-outings",
        title: "Team outings in Portland",
        heading: "Team outings and company events around Portland",
        description: "Plan a team outing in Portland, Beaverton or Hillsboro. Activity venues and restaurants send packages for your group and budget.",
        intro:
          "Bowling and pizza, a brewery mezzanine, simulators with catering: tell us the headcount and budget and venues that can host your team reply with a package. Share the shortlist with co-workers before you choose.",
        points: [
          "Activities, meals or both in one booking",
          "Per-person or total budgets, with one bill for the company",
          "A shareable shortlist for the people who need to sign off",
          "Close to west-side offices in Beaverton and Hillsboro",
        ],
        kind: "either",
      },
    ],
  },
];

export function findArea(slug: string): Area | undefined {
  return AREAS.find((area) => area.slug === slug);
}
