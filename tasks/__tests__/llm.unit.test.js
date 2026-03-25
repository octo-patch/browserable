/**
 * Unit tests for MiniMax LLM provider integration in llm.js
 *
 * Tests cover:
 * - MiniMax model definitions (endpoint, capabilities)
 * - API key management (account-level and server-level)
 * - Model filtering based on available keys
 * - Response format handling
 * - Image fallback behavior
 */

const axios = require("axios");

// Mock axios
jest.mock("axios", () => {
    const mockAxiosInstance = {
        post: jest.fn(),
        get: jest.fn(),
    };
    const axiosModule = {
        create: jest.fn(() => mockAxiosInstance),
        get: jest.fn(),
        __mockInstance: mockAxiosInstance,
    };
    return axiosModule;
});

// Mock the db module
const mockQuery = jest.fn();
jest.mock("../services/db", () => ({
    getTasksDB: jest.fn(() => ({
        query: mockQuery,
    })),
}));

const axiosMockInstance = axios.__mockInstance;

// Helper to set up default DB mock behavior
function setupDefaultDBMock() {
    mockQuery.mockImplementation((sql) => {
        if (sql.includes("SELECT metadata FROM browserable.accounts")) {
            return { rows: [] };
        }
        if (sql.includes("INSERT INTO browserable.llm_calls")) {
            return { rows: [{ id: "test-call-id" }] };
        }
        return { rows: [] };
    });
}

// Helper for a successful LLM response
function mockSuccessResponse(content = { result: "ok" }) {
    axiosMockInstance.post.mockResolvedValueOnce({
        data: {
            choices: [
                {
                    message: {
                        content: JSON.stringify(content),
                    },
                },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        },
    });
}

// Import after mocks are set up
const { callOpenAICompatibleLLMWithRetry } = require("../services/llm");

describe("MiniMax LLM Provider - Unit Tests", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Clear env vars
        delete process.env.MINIMAX_API_KEY;
        delete process.env.OPENAI_API_KEY;
        delete process.env.CLAUDE_API_KEY;
        delete process.env.GEMINI_API_KEY;
        delete process.env.DEEPSEEK_API_KEY;
        delete process.env.QWEN_API_KEY;
        setupDefaultDBMock();
    });

    describe("Server-level API key mapping", () => {
        test("should map MINIMAX_API_KEY to minimax-m2.7 model", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.minimax.io/v1/chat/completions",
                expect.objectContaining({
                    model: "MiniMax-M2.7",
                }),
                expect.objectContaining({
                    headers: {
                        Authorization: "Bearer test-minimax-key",
                    },
                })
            );
        });

        test("should map MINIMAX_API_KEY to minimax-m2.7-highspeed model", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7-highspeed",
                max_tokens: 100,
                metadata: {},
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.minimax.io/v1/chat/completions",
                expect.objectContaining({
                    model: "MiniMax-M2.7-highspeed",
                }),
                expect.objectContaining({
                    headers: {
                        Authorization: "Bearer test-minimax-key",
                    },
                })
            );
        });

        test("should not include MiniMax models when MINIMAX_API_KEY is not set", async () => {
            process.env.OPENAI_API_KEY = "test-openai-key";

            await expect(
                callOpenAICompatibleLLMWithRetry({
                    messages: [{ role: "user", content: "test" }],
                    model: "minimax-m2.7",
                    max_tokens: 100,
                    metadata: {},
                })
            ).rejects.toThrow("No valid models found");
        });
    });

    describe("Account-level API key mapping", () => {
        test("should map account minimax key to MiniMax models", async () => {
            mockQuery.mockImplementation((sql) => {
                if (
                    sql.includes(
                        "SELECT metadata FROM browserable.accounts"
                    )
                ) {
                    return {
                        rows: [
                            {
                                metadata: {
                                    userApiKeys: {
                                        minimax: "account-minimax-key",
                                    },
                                },
                            },
                        ],
                    };
                }
                if (sql.includes("INSERT INTO browserable.llm_calls")) {
                    return { rows: [{ id: "test-call-id" }] };
                }
                return { rows: [] };
            });

            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: { accountId: "test-account-id" },
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.minimax.io/v1/chat/completions",
                expect.objectContaining({
                    model: "MiniMax-M2.7",
                }),
                expect.objectContaining({
                    headers: {
                        Authorization: "Bearer account-minimax-key",
                    },
                })
            );
        });
    });

    describe("MiniMax model capabilities", () => {
        test("should use correct API endpoint for MiniMax", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.minimax.io/v1/chat/completions",
                expect.anything(),
                expect.anything()
            );
        });

        test("should support JSON schema output for MiniMax models", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";

            const jsonSchema = {
                type: "json_schema",
                json_schema: {
                    name: "test_schema",
                    schema: {
                        type: "object",
                        properties: {
                            answer: { type: "string" },
                        },
                    },
                },
            };

            mockSuccessResponse({ answer: "hello" });

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
                jsonSchema,
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    response_format: jsonSchema,
                }),
                expect.anything()
            );
        });

        test("should support JSON object output for MiniMax models", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    response_format: { type: "json_object" },
                }),
                expect.anything()
            );
        });

        test("should fallback to gpt-4o when MiniMax model is used with images", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            process.env.OPENAI_API_KEY = "test-openai-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [
                    {
                        role: "user",
                        content: [
                            { type: "text", text: "describe this" },
                            {
                                type: "image_url",
                                image_url: {
                                    url: "https://example.com/image.png",
                                },
                            },
                        ],
                    },
                ],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            // Should fallback to gpt-4o since MiniMax doesn't support images
            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.openai.com/v1/chat/completions",
                expect.objectContaining({
                    model: "gpt-4o",
                }),
                expect.anything()
            );
        });

        test("should NOT fallback to gpt-4o for text-only messages on MiniMax", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            process.env.OPENAI_API_KEY = "test-openai-key";
            mockSuccessResponse();

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "hello world" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            // Should use MiniMax endpoint, not gpt-4o
            expect(axiosMockInstance.post).toHaveBeenCalledWith(
                "https://api.minimax.io/v1/chat/completions",
                expect.objectContaining({
                    model: "MiniMax-M2.7",
                }),
                expect.anything()
            );
        });
    });

    describe("Retry logic with MiniMax models", () => {
        test("should retry with multiple MiniMax models", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";

            // First call fails, second succeeds
            axiosMockInstance.post
                .mockRejectedValueOnce(new Error("API error"))
                .mockResolvedValueOnce({
                    data: {
                        choices: [
                            {
                                message: {
                                    content: JSON.stringify({ result: "ok" }),
                                },
                            },
                        ],
                        usage: { prompt_tokens: 10, completion_tokens: 5 },
                    },
                });

            const result = await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                models: ["minimax-m2.7", "minimax-m2.7-highspeed"],
                max_tokens: 100,
                metadata: {},
                max_attempts: 2,
            });

            expect(result).toEqual({ result: "ok" });
            expect(axiosMockInstance.post).toHaveBeenCalledTimes(2);
        });

        test("should support mixed provider retry (MiniMax then OpenAI)", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            process.env.OPENAI_API_KEY = "test-openai-key";

            // First call (MiniMax) fails, second (OpenAI) succeeds
            axiosMockInstance.post
                .mockRejectedValueOnce(new Error("MiniMax error"))
                .mockResolvedValueOnce({
                    data: {
                        choices: [
                            {
                                message: {
                                    content: JSON.stringify({ result: "fallback ok" }),
                                },
                            },
                        ],
                        usage: { prompt_tokens: 10, completion_tokens: 5 },
                    },
                });

            const result = await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                models: ["minimax-m2.7", "gpt-4o"],
                max_tokens: 100,
                metadata: {},
                max_attempts: 2,
            });

            expect(result).toEqual({ result: "fallback ok" });
        });
    });

    describe("Response parsing", () => {
        test("should parse valid JSON response from MiniMax", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";
            mockSuccessResponse({ action: "click", selector: "#btn" });

            const result = await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            expect(result).toEqual({ action: "click", selector: "#btn" });
        });

        test("should parse JSON with leading/trailing whitespace from MiniMax", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";

            axiosMockInstance.post.mockResolvedValueOnce({
                data: {
                    choices: [
                        {
                            message: {
                                content:
                                    '  {"action": "navigate"}  ',
                            },
                        },
                    ],
                    usage: { prompt_tokens: 10, completion_tokens: 5 },
                },
            });

            const result = await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            expect(result).toEqual({ action: "navigate" });
        });
    });

    describe("Token usage tracking", () => {
        test("should log token usage to database for MiniMax calls", async () => {
            process.env.MINIMAX_API_KEY = "test-minimax-key";

            const tokenUsage = {
                prompt_tokens: 150,
                completion_tokens: 50,
                total_tokens: 200,
            };

            axiosMockInstance.post.mockResolvedValueOnce({
                data: {
                    choices: [
                        {
                            message: {
                                content: JSON.stringify({ result: "ok" }),
                            },
                        },
                    ],
                    usage: tokenUsage,
                },
            });

            await callOpenAICompatibleLLMWithRetry({
                messages: [{ role: "user", content: "test" }],
                model: "minimax-m2.7",
                max_tokens: 100,
                metadata: {},
            });

            // Check that the UPDATE query was called with token_meta
            const updateCall = mockQuery.mock.calls.find(
                (call) =>
                    call[0].includes("UPDATE") &&
                    call[0].includes("token_meta")
            );
            expect(updateCall).toBeDefined();
            expect(JSON.parse(updateCall[1][2])).toEqual(tokenUsage);
        });
    });
});
