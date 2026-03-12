/**
 * Shared contract for all framework log parsers.
 * Every adapter (WDIO, Playwright, Cypress, etc.) must implement this interface.
 */
export interface LogParser {
  /**
   * Parse raw log/report content and return per-spec results.
   * @param input - Raw string content of the log or report file
   */
  parse(input: string): ParsedTestResult[];
}

/**
 * Normalised per-spec result produced by any LogParser.
 */
export interface ParsedTestResult {
  /**
   * Relative spec path without extension, e.g. "group-a/spec-one" or "group-b/spec-two".
   * Matches the key format used in weights JSON files.
   */
  specKey: string;

  /**
   * Average execution time in **seconds** across all observed runs of this spec.
   */
  duration: number;

  /**
   * Maximum number of test scenarios/cases observed across all runs.
   * For file-level frameworks (Vitest/Jest), defaults to 1.
   */
  count: number;
}
