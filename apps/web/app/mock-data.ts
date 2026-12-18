// Prototype-only records. Replace this module with an API adapter during integration.
export type Task = {
  id: string | number;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee: string;
  assigneeId?: string;
  assigneeEmail?: string;
  creator: string;
  creatorId?: string;
  categories: string[];
  categoryIds?: string[];
  version?: number;
  due: string;
  created: string;
};
export const sampleTasks: Task[] = [
  {
    id: 101,
    title: "Prepare the spring campaign brief",
    description:
      "Bring together the campaign goals, audience, and key deliverables for the upcoming planning session.",
    status: "In progress",
    priority: "High",
    assignee: "Maya Chen",
    creator: "Alex Morgan",
    categories: ["Marketing"],
    created: "2026-12-12",
    due: "2026-12-20",
  },
  {
    id: 102,
    title: "Review onboarding flow updates",
    description:
      "Review the proposed onboarding changes and share feedback with the team.",
    status: "In review",
    priority: "High",
    assignee: "Jordan Lee",
    creator: "Maya Chen",
    categories: ["Design"],
    created: "2026-12-12",
    due: "2026-12-19",
  },
  {
    id: 103,
    title: "Document the release checklist",
    description: "Capture the steps and owners for a smooth release.",
    status: "To do",
    priority: "Medium",
    assignee: "Alex Morgan",
    creator: "Maya Chen",
    categories: ["Operations"],
    created: "2026-12-12",
    due: "2026-12-23",
  },
  {
    id: 104,
    title: "Fix mobile navigation overlap",
    description:
      "Investigate the navigation overlap on smaller screens and verify the fix.",
    status: "In progress",
    priority: "High",
    assignee: "Sam Rivera",
    creator: "Alex Morgan",
    categories: ["Bug Fix"],
    created: "2026-12-12",
    due: "2026-12-18",
  },
  {
    id: 105,
    title: "Organize customer feedback themes",
    description:
      "Group recent feedback into themes for the next product review.",
    status: "To do",
    priority: "Low",
    assignee: "Maya Chen",
    creator: "Jordan Lee",
    categories: ["Operations"],
    created: "2026-12-12",
    due: "2027-01-08",
  },
  {
    id: 106,
    title: "Update component guidelines",
    description:
      "Reflect the latest decisions in the shared component guidelines.",
    status: "Done",
    priority: "Medium",
    assignee: "Jordan Lee",
    creator: "Alex Morgan",
    categories: ["Design"],
    created: "2026-12-12",
    due: "2026-12-15",
  },
];
