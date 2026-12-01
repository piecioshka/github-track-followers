import { describe, it, expect, vi, afterEach } from "vitest";

import { run } from "./cli";

describe("cli", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("should show help with the real binary name", () => {
        const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
        run(["--help"]);
        const help = String(logSpy.mock.calls[0][0]);
        expect(help).toContain("Usage: github-track-followers -u <username>");
        expect(help).toContain("GITHUB_TOKEN");
        expect(process.exit).toHaveBeenCalledWith(0);
    });
});
