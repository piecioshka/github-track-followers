import { styleText } from "node:util";
import createDebug from "debug";

import { Report } from "./report";
import { githubUrl } from "./config";
import type { Follower } from "./types";

const debug = createDebug("github-track-followers:tracker");

const pkg = require("../package.json");

export interface TrackerOptions {
    format: string;
    username: string;
}

export interface FollowersPage {
    body: Follower[];
}

function readToken(): string | undefined {
    const token = process.env.GITHUB_TOKEN?.trim();
    return token ? token : undefined;
}

function buildHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": `github-track-followers/${pkg.version}`,
        "X-GitHub-Api-Version": "2022-11-28",
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    return headers;
}

function redact(message: string, token?: string): string {
    return token ? message.split(token).join("***") : message;
}

function formatResetTime(resetHeader: string | null): string | undefined {
    const seconds = Number(resetHeader);
    if (!resetHeader || !Number.isFinite(seconds) || seconds <= 0) {
        return undefined;
    }
    const iso = new Date(seconds * 1000).toISOString();
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

async function readErrorMessage(response: Response): Promise<string> {
    const text = await response.text().catch(() => "");
    try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.message === "string") {
            return parsed.message;
        }
    } catch (_err) {}
    return `HTTP ${response.status} ${response.statusText}`.trim();
}

function isRateLimited(response: Response): boolean {
    if (response.status === 429) {
        return true;
    }
    return (
        response.status === 403 &&
        response.headers.get("x-ratelimit-remaining") === "0"
    );
}

function rateLimitMessage(response: Response, token?: string): string {
    const reset = formatResetTime(response.headers.get("x-ratelimit-reset"));
    const when = reset ? ` Limit resets at ${reset}.` : "";
    const hint = token
        ? ""
        : " Set GITHUB_TOKEN to raise the limit from 60 to 5000 requests per hour.";
    return `GitHub API rate limit exceeded.${when}${hint}`;
}

async function describeHttpError(
    response: Response,
    token?: string
): Promise<string> {
    if (isRateLimited(response)) {
        return rateLimitMessage(response, token);
    }
    const message = await readErrorMessage(response);
    if (response.status === 401) {
        return `${message} (check GITHUB_TOKEN)`;
    }
    return message;
}

export class Tracker {
    page: number;
    username: string;
    format: string;
    followers: Follower[];

    constructor({ format, username }: TrackerOptions) {
        this.page = 1;
        this.username = username;
        this.format = format;
        this.followers = [];
    }

    buildURL(): string {
        return githubUrl({
            username: this.username,
            page: this.page,
        });
    }

    _collectFollowers(response: FollowersPage): void {
        this.followers.push(...response.body);
    }

    async _fetchPage(token?: string): Promise<FollowersPage> {
        const url = this.buildURL();
        debug("GET %s (authenticated: %s)", url, Boolean(token));
        const response = await fetch(url, { headers: buildHeaders(token) });
        if (!response.ok) {
            throw new Error(await describeHttpError(response, token));
        }
        const body: unknown = await response.json();
        if (!Array.isArray(body)) {
            throw new Error("Unexpected response from GitHub API");
        }
        return { body };
    }

    async fetchFollowers(cb?: () => void): Promise<void> {
        const token = readToken();
        try {
            for (;;) {
                const response = await this._fetchPage(token);
                if (Tracker.isEmptyFollowerList(response)) {
                    break;
                }
                this._collectFollowers(response);
                this.page++;
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            Tracker.displayException(redact(message, token));
            cb && cb();
            return;
        }

        const { format, username, followers } = this;
        const report = new Report({ format, username, followers });
        report.render();
        cb && cb();
    }

    static isEmptyFollowerList(response: FollowersPage): boolean {
        return Boolean(response) && response.body.length === 0;
    }

    static displayException(error: string): void {
        console.error(styleText("red", error));
        process.exit(1);
    }
}
