export interface GithubUrlOptions {
    username: string;
    page: number;
}

export const perPage = 100;

export const defaultFormat = "plain";

export function githubUrl({ username, page }: GithubUrlOptions): string {
    const login = encodeURIComponent(username);
    return `https://api.github.com/users/${login}/followers?per_page=${perPage}&page=${page}`;
}
