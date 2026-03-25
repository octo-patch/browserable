/**
 * Integration tests for MiniMax LLM provider.
 *
 * These tests verify actual API connectivity with MiniMax.
 * They require MINIMAX_API_KEY to be set in the environment.
 * Skipped automatically when the key is not available.
 */

const axios = require("axios");

const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY;
const MINIMAX_ENDPOINT = "https://api.minimax.io/v1/chat/completions";

const describeIfKey = MINIMAX_API_KEY ? describe : describe.skip;

/**
 * Strip MiniMax <think>...</think> tags from response content
 */
function stripThinkTags(content) {
    return content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

describeIfKey("MiniMax LLM Provider - Integration Tests", () => {
    jest.setTimeout(60000);

    test("should complete a basic chat request with MiniMax-M2.7", async () => {
        const response = await axios.post(
            MINIMAX_ENDPOINT,
            {
                model: "MiniMax-M2.7",
                messages: [
                    {
                        role: "user",
                        content:
                            'Return a JSON object with a single key "hello" and value "world". Output JSON only, no other text.',
                    },
                ],
                response_format: { type: "json_object" },
                max_tokens: 500,
            },
            {
                headers: {
                    Authorization: `Bearer ${MINIMAX_API_KEY}`,
                    "Content-Type": "application/json",
                },
            }
        );

        expect(response.status).toBe(200);
        expect(response.data.choices).toBeDefined();
        expect(response.data.choices.length).toBeGreaterThan(0);

        const content = stripThinkTags(
            response.data.choices[0].message.content
        );
        const parsed = JSON.parse(content);
        expect(parsed.hello).toBe("world");
    });

    test("should complete a basic chat request with MiniMax-M2.7-highspeed", async () => {
        const response = await axios.post(
            MINIMAX_ENDPOINT,
            {
                model: "MiniMax-M2.7-highspeed",
                messages: [
                    {
                        role: "user",
                        content:
                            'Return a JSON object with key "status" and value "ok". Output JSON only, no other text.',
                    },
                ],
                response_format: { type: "json_object" },
                max_tokens: 500,
            },
            {
                headers: {
                    Authorization: `Bearer ${MINIMAX_API_KEY}`,
                    "Content-Type": "application/json",
                },
            }
        );

        expect(response.status).toBe(200);
        expect(response.data.choices).toBeDefined();

        const content = stripThinkTags(
            response.data.choices[0].message.content
        );
        const parsed = JSON.parse(content);
        expect(parsed.status).toBe("ok");
    });

    test("should include usage/token statistics in response", async () => {
        const response = await axios.post(
            MINIMAX_ENDPOINT,
            {
                model: "MiniMax-M2.7",
                messages: [
                    {
                        role: "user",
                        content:
                            'Return JSON: {"count": 1}. Output JSON only, no other text.',
                    },
                ],
                response_format: { type: "json_object" },
                max_tokens: 500,
            },
            {
                headers: {
                    Authorization: `Bearer ${MINIMAX_API_KEY}`,
                    "Content-Type": "application/json",
                },
            }
        );

        expect(response.data.usage).toBeDefined();
        expect(response.data.usage.prompt_tokens).toBeGreaterThan(0);
        expect(response.data.usage.completion_tokens).toBeGreaterThan(0);
    });
});
