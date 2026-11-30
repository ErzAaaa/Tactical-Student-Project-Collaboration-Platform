import { z } from "zod";

export const profilePatchSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  role_title: z.string().trim().max(120).nullable().optional(),
  bio: z.string().trim().max(300).nullable().optional(),
  institution: z.string().trim().min(1).max(160).optional(),
  faculty: z.string().trim().min(1).max(160).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  privacy_consent: z.literal(true).optional(),
  onboarding_completed: z.literal(true).optional(),
});

export const createApplicationSchema = z.object({
  project_id: z.string().uuid(),
  cover_letter: z.string().trim().min(1).max(300),
  github_repo_link: z.string().url().refine(
    (value) => {
      const url = new URL(value);
      return url.protocol === "https:";
    },
    "URL must use HTTPS"
  ).nullable().optional(),
});

export const decideApplicationSchema = z.object({
  status: z.enum(["shortlisted", "accepted", "rejected"]),
  rejection_reason: z.string().trim().max(300).nullable().optional(),
});

export const createProjectSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(1000),
  category: z.string().trim().min(1).max(80),
  required_skills: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  target_members: z.number().int().min(1).max(25).optional(),
  deadline: z.string().datetime(),
  status: z.enum(["open", "in_progress", "closed"]).optional(),
});
