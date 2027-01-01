export type ClubAnnouncement = {
  id: string;
  team_id: string | null;
  team_name: string | null;
  title: string;
  body: string;
  created_at: string;
};
