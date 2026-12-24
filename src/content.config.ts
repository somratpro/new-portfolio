import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

const buttonSchema = z.object({
  enable: z.boolean(),
  label: z.string(),
  link: z.string(),
});

const statSchema = z.object({
  value: z.number(),
  suffix: z.string().optional(),
  label: z.string(),
});

const productSchema = z.object({
  name: z.string(),
  tagline: z.string(),
  description: z.string(),
  image: z.string(),
  alt: z.string(),
  url: z.string(),
});

// Homepage collection schema
const homepageCollection = defineCollection({
  loader: glob({ pattern: "**/-*.{md,mdx}", base: "src/content/homepage" }),
  schema: z.object({
    hero: z.object({
      first_name: z.string(),
      last_name: z.string(),
      content: z.string(),
      buttons: z.array(buttonSchema),
    }),
    about: z.object({
      title: z.string(),
      content: z.string(),
      image: z.string(),
      facts: z.array(z.object({ label: z.string(), value: z.string() })),
    }),
    experience: z.object({
      title: z.string(),
      note: z.string(),
      button: buttonSchema,
      jobs: z.array(
        z.object({
          role: z.string(),
          company: z.string(),
          url: z.string(),
          period: z.string(),
          description: z.string(),
          tags: z.array(z.string()).default(() => []),
        }),
      ),
    }),
    skills: z.object({
      title: z.string(),
      groups: z.array(
        z.object({
          name: z.string(),
          // icon: a react-icons name (Fa*, Si*) or the path of a one-colour SVG
          items: z.array(z.object({ name: z.string(), icon: z.string() })),
        }),
      ),
    }),
    projects: z.object({
      // shared name prefix of the self-hosting tools, e.g. "Hugging" + "Mes"
      series: z.string(),
      github: z.string(),
      items: z.array(
        z.object({
          name: z.string(),
          description: z.string(),
          url: z.string(),
          stars: z.number(),
          language: z.string(),
          featured: z.boolean().optional(),
          archived: z.boolean().optional(),
        }),
      ),
    }),
    work: z.object({
      title: z.string(),
      content: z.string(),
      flagship: productSchema.extend({ role: z.string(), repoUrl: z.string() }),
      items: z.array(productSchema),
    }),
    companyprojects: z.object({
      title: z.string(),
      content: z.string(),
      links: z.array(z.object({ label: z.string(), url: z.string() })),
      items: z.array(
        z.object({
          name: z.string(),
          description: z.string(),
          url: z.string(),
          stars: z.number(),
          language: z.string(),
          company: z.string(),
          archived: z.boolean().optional(),
        }),
      ),
    }),
    opensource: z.object({
      title: z.string(),
      content: z.string(),
      stats: z.array(statSchema),
      button: buttonSchema,
    }),
    services: z.object({
      title: z.string(),
      items: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
          // one checkable fact that backs the description up
          proof: z.string(),
        }),
      ),
    }),
    contact: z.object({
      title: z.string(),
      content: z.string(),
      location: z.string(),
      availability: z.string(),
      email: z.string(),
      buttons: z.array(buttonSchema),
    }),
  }),
});

// Export collections
export const collections = {
  homepage: homepageCollection,
};
