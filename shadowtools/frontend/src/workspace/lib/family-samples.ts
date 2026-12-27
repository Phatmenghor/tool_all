/* Loads one-click sample inputs for tools that ship documentation fixtures but no stored examples. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

export interface FamilyExample {
  label: string;
  text: string;
  options?: Record<string, unknown>;
}

interface Fixture {
  source?: string;
  options?: Record<string, unknown>;
}

const LABELS = {
  basic: { en: "Basic example", kh: "ឧទាហរណ៍មូលដ្ឋាន" },
  advanced: { en: "Advanced example", kh: "ឧទាហរណ៍កម្រិតខ្ពស់" },
};

function toExamples(fixtures: (Fixture | undefined)[], kh: boolean): FamilyExample[] {
  const names = [LABELS.basic, LABELS.advanced];
  const out: FamilyExample[] = [];
  fixtures.forEach((fixture, i) => {
    if (!fixture || (!fixture.source?.trim() && !fixture.options)) return;
    out.push({ label: kh ? names[i].kh : names[i].en, text: fixture.source ?? "", options: fixture.options });
  });
  return out;
}

/** Basic and advanced samples from the YAML, XML or SQL documentation fixtures; empty for other tools. */
export async function loadFamilySamples(slug: string, kh: boolean): Promise<FamilyExample[]> {
  try {
    if ((CLIENT_CATEGORY_SLUGS["yaml-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/docs/yaml/samples");
      return toExamples([m.yamlSamples[slug], m.advancedYamlSamples[slug]], kh);
    }
    if ((CLIENT_CATEGORY_SLUGS["xml-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/docs/xml/samples");
      return toExamples([m.xmlSamples[slug]], kh);
    }
    if ((CLIENT_CATEGORY_SLUGS["sql-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/docs/sql/samples");
      return toExamples([...m.getSqlSamples(slug)], kh);
    }
    if ((CLIENT_CATEGORY_SLUGS["encoding-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/encoding");
      const tool = m.ENCODING_TOOLS[slug];
      return toExamples(tool ? tool.samples.map((x) => ({ source: x.input, options: x.options })) : [], kh);
    }
    if ((CLIENT_CATEGORY_SLUGS["api-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/api");
      const tool = m.API_TOOLS[slug];
      return toExamples(tool ? tool.samples.map((x) => ({ source: x.input, options: x.options })) : [], kh);
    }
    if ((CLIENT_CATEGORY_SLUGS["uuid-id-generators"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/uuid");
      const tool = m.UUID_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
    if ((CLIENT_CATEGORY_SLUGS["data-generators"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/datagen");
      const tool = m.DG_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
    if ((CLIENT_CATEGORY_SLUGS["url-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/url");
      const tool = m.URL_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
    if ((CLIENT_CATEGORY_SLUGS["docker-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/docker");
      const tool = m.DOCKER_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
    if ((CLIENT_CATEGORY_SLUGS["cron-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/cron");
      const tool = m.CRON_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
    if ((CLIENT_CATEGORY_SLUGS["git-tools"] as readonly string[]).includes(slug)) {
      const m = await import("@/tools/client/git");
      const tool = m.GIT_TOOLS[slug];
      return toExamples(
        tool
          ? tool.samples.map((s) => {
              const { input, ...rest } = s;
              return { source: input === undefined ? "" : String(input), options: rest };
            })
          : [],
        kh,
      );
    }
  } catch {
    return [];
  }
  return [];
}
