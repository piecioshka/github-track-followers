import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { trackOptionsFactory } from "../mocks/trackOptions.mock";
import { Tracker } from "./tracker";

interface FakeResponseInit {
    status?: number;
    headers?: Record<string, string>;
}

function jsonResponse(body: unknown, init: FakeResponseInit = {}): Response {
    return new Response(JSON.stringify(body), {
        status: init.status ?? 200,
        headers: { "content-type": "application/json", ...init.headers },
    });
}

function headerOf(call: unknown[], name: string): string | null {
    const init = call[1] as RequestInit | undefined;
    return new Headers(init?.headers).get(name);
}

const FAKE_TOKEN = "ghp_fake_token_for_tests_only";

describe("Tracker", () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        vi.stubEnv("GITHUB_TOKEN", "");
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    describe("buildURL", () => {
        it("should returns a URL point to github.com with username", () => {
            const opts = trackOptionsFactory({ username: "piecioshka" });
            const t = new Tracker(opts);
            const url = t.buildURL();
            expect(url).toMatch(/github\.com/);
            expect(url).toMatch(new RegExp(opts.username));
        });

        it("should encode the username", () => {
            const opts = trackOptionsFactory({ username: "a/../b?x=1#" });
            const t = new Tracker(opts);
            expect(t.buildURL()).toBe(
                "https://api.github.com/users/a%2F..%2Fb%3Fx%3D1%23/followers?per_page=100&page=1"
            );
        });
    });

    describe("fetchFollowers", () => {
        it("should walk through all pages and render the report", async () => {
            const follower1 = { login: "fake-login" };
            const follower2 = { login: "other-login" };
            fetchMock
                .mockResolvedValueOnce(jsonResponse([follower1]))
                .mockResolvedValueOnce(jsonResponse([follower2]))
                .mockResolvedValueOnce(jsonResponse([]));

            const opts = trackOptionsFactory({ username: "piecioshka" });
            const t = new Tracker(opts);
            const logSpy = vi
                .spyOn(console, "log")
                .mockImplementation(() => {});
            const cb = vi.fn();
            await t.fetchFollowers(cb);

            expect(fetchMock).toHaveBeenCalledTimes(3);
            expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
                "https://api.github.com/users/piecioshka/followers?per_page=100&page=1",
                "https://api.github.com/users/piecioshka/followers?per_page=100&page=2",
                "https://api.github.com/users/piecioshka/followers?per_page=100&page=3",
            ]);
            expect(t.followers).toEqual([follower1, follower2]);
            expect(logSpy).toHaveBeenCalledTimes(1);
            expect(cb).toHaveBeenCalledTimes(1);
        });

        it("should not send Authorization header without GITHUB_TOKEN", async () => {
            fetchMock.mockResolvedValueOnce(jsonResponse([]));
            vi.spyOn(console, "log").mockImplementation(() => {});

            await new Tracker(trackOptionsFactory()).fetchFollowers();

            expect(
                headerOf(fetchMock.mock.calls[0], "authorization")
            ).toBeNull();
            expect(
                headerOf(fetchMock.mock.calls[0], "user-agent")
            ).toBeTruthy();
        });

        it("should send Bearer token from GITHUB_TOKEN", async () => {
            vi.stubEnv("GITHUB_TOKEN", FAKE_TOKEN);
            fetchMock
                .mockResolvedValueOnce(jsonResponse([{ login: "x" }]))
                .mockResolvedValueOnce(jsonResponse([]));
            vi.spyOn(console, "log").mockImplementation(() => {});

            await new Tracker(trackOptionsFactory()).fetchFollowers();

            for (const call of fetchMock.mock.calls) {
                expect(headerOf(call, "authorization")).toBe(
                    `Bearer ${FAKE_TOKEN}`
                );
            }
        });

        it("should report GitHub error message and exit with 1", async () => {
            fetchMock.mockResolvedValueOnce(
                jsonResponse({ message: "Not Found" }, { status: 404 })
            );
            const errorSpy = vi
                .spyOn(console, "error")
                .mockImplementation(() => {});
            const cb = vi.fn();

            await new Tracker(trackOptionsFactory()).fetchFollowers(cb);

            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(String(errorSpy.mock.calls[0][0])).toContain("Not Found");
            expect(process.exit).toHaveBeenCalledWith(1);
            expect(cb).toHaveBeenCalledTimes(1);
        });

        it("should handle network errors", async () => {
            fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
            const errorSpy = vi
                .spyOn(console, "error")
                .mockImplementation(() => {});

            await new Tracker(trackOptionsFactory()).fetchFollowers();

            expect(String(errorSpy.mock.calls[0][0])).toContain("fetch failed");
            expect(process.exit).toHaveBeenCalledWith(1);
        });

        it.each([403, 429])(
            "should explain rate limit (%i) with reset time",
            async (status) => {
                const reset = Date.UTC(2026, 11, 1, 18, 45) / 1000;
                fetchMock.mockResolvedValueOnce(
                    jsonResponse(
                        { message: "API rate limit exceeded for 1.2.3.4." },
                        {
                            status,
                            headers: {
                                "x-ratelimit-remaining": "0",
                                "x-ratelimit-reset": String(reset),
                            },
                        }
                    )
                );
                const errorSpy = vi
                    .spyOn(console, "error")
                    .mockImplementation(() => {});

                await new Tracker(trackOptionsFactory()).fetchFollowers();

                const message = String(errorSpy.mock.calls[0][0]);
                expect(message).toContain("rate limit");
                expect(message).toContain("2026-12-01 18:45 UTC");
                expect(message).toContain("GITHUB_TOKEN");
                expect(process.exit).toHaveBeenCalledWith(1);
            }
        );

        it("should never leak the token in error messages", async () => {
            vi.stubEnv("GITHUB_TOKEN", FAKE_TOKEN);
            fetchMock.mockResolvedValueOnce(
                jsonResponse(
                    { message: `Bad credentials ${FAKE_TOKEN}` },
                    { status: 401 }
                )
            );
            const errorSpy = vi
                .spyOn(console, "error")
                .mockImplementation(() => {});

            await new Tracker(trackOptionsFactory()).fetchFollowers();

            const message = String(errorSpy.mock.calls[0][0]);
            expect(message).toContain("Bad credentials");
            expect(message).not.toContain(FAKE_TOKEN);
        });
    });
});
