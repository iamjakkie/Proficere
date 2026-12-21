import { AppError, githubRepo, stepsFromReadme } from "@progress-island/shared";
import { assertFollowAlongUrl } from "./shelf-store.js";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

export type FollowAlongPreview = {
  titles: string[];
  notes: string[];
};

/** Read step titles that are actually in the public README or page. Nothing is invented. */
export async function fetchFollowAlongSteps(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FollowAlongPreview> {
  assertFollowAlongUrl(url);
  const repo = githubRepo(url);
  if (repo) return fetchGithubReadme(repo.owner, repo.repo, fetchImpl);
  return fetchPageHeadings(url, fetchImpl);
}

async function fetchGithubReadme(
  owner: string,
  repo: string,
  fetchImpl: typeof fetch,
): Promise<FollowAlongPreview> {
  let response: Response;
  try {
    response = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}/readme`, {
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
      headers: {
        Accept: "application/vnd.github.raw",
        "User-Agent": BROWSER_UA,
      },
    });
  } catch {
    throw new AppError(
      "Could not fetch that GitHub README. Paste the step titles instead.",
      "follow_along_blocked",
      400,
    );
  }
  if (response.status === 404) {
    return { titles: [], notes: ["That repository has no public README. Paste the step titles, or leave it as one item."] };
  }
  if (!response.ok) {
    throw new AppError(
      `GitHub returned ${response.status} for that README. Paste the step titles instead.`,
      "follow_along_blocked",
      400,
    );
  }
  const markdown = await response.text();
  const titles = stepsFromReadme(markdown);
  if (!titles.length) {
    return {
      titles: [],
      notes: ["The README has no module list to confirm. Paste step titles, or leave this as one item."],
    };
  }
  return { titles, notes: ["Headings read from the public README. Confirm them before they are stored."] };
}

async function fetchPageHeadings(url: string, fetchImpl: typeof fetch): Promise<FollowAlongPreview> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
      headers: {
        Accept: "text/html,application/xhtml+xml,text/markdown,text/plain",
        "User-Agent": BROWSER_UA,
      },
    });
  } catch {
    throw new AppError(
      "Could not fetch that page. Paste the step titles instead.",
      "follow_along_blocked",
      400,
    );
  }
  if (!response.ok) {
    throw new AppError(
      `That page returned ${response.status}. Paste the step titles instead.`,
      "follow_along_blocked",
      400,
    );
  }
  const text = await response.text();
  const fromMarkdown = stepsFromReadme(text);
  if (fromMarkdown.length) {
    return { titles: fromMarkdown, notes: ["Headings read from the page. Confirm them before they are stored."] };
  }
  const headings = [...text.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) =>
      match[1]
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((title) => title.length >= 2 && title.length <= 180);
  const unique: string[] = [];
  for (const title of headings) {
    if (unique.some((item) => item.toLowerCase() === title.toLowerCase())) continue;
    unique.push(title);
    if (unique.length >= 80) break;
  }
  if (unique.length < 2) {
    return { titles: [], notes: ["That page has no step list to confirm. Paste step titles, or leave this as one item."] };
  }
  return { titles: unique, notes: ["Headings read from the page. Confirm them before they are stored."] };
}
