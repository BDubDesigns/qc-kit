import type { FullConfig, Reporter, Suite, TestCase, TestResult, TestRun } from '@playwright/test/reporter';
/** A test's key in the timings: its project, file and titles. */
export declare function testKey(test: TestCase): string;
export default class ShardReporter implements Reporter {
    private readonly timingsFile;
    private readonly timesOut;
    private readonly measured;
    preprocess({ config, suite, testRun, }: {
        config: FullConfig;
        suite: Suite;
        testRun: TestRun;
    }): Promise<void>;
    onTestEnd(test: TestCase, result: TestResult): void;
    onEnd(): void;
    printsToStdio(): boolean;
}
