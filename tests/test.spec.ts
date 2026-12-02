import { describe, it, expect } from "vitest";
import dedent from "dedent";

import { process } from "./util/index.js";

const source = dedent`
  import x from "y";

  Hi

  export const b = 1;
`;

describe("remark-mdx-remove-esm", () => {
  // ******************************************
  it("with no options", async () => {
    expect(String(await process(source))).toMatchInlineSnapshot(`"<p>Hi</p>"`);
  });

  // ******************************************
  it("only imports", async () => {
    expect(String(await process(source, "import"))).toMatchInlineSnapshot(`
      "<p>Hi</p>
      export const b = 1;"
    `);
  });

  // ******************************************
  it("only exports", async () => {
    expect(String(await process(source, "export"))).toMatchInlineSnapshot(`
      "import x from "y";
      <p>Hi</p>"
    `);
  });

  // ******************************************
  it("with array options - 1", async () => {
    const disableExports = true;
    const disableImports = true;

    const mdxRemoveEsmOptions = [disableExports && "export", disableImports && "import"];

    expect(String(await process(source, mdxRemoveEsmOptions))).toMatchInlineSnapshot(`
      "<p>Hi</p>"
    `);
  });

  // ******************************************
  it("with array options - 2", async () => {
    const disableExports = true;
    const disableImports = false;

    const mdxRemoveEsmOptions = [disableExports && "export", disableImports && "import"];

    expect(String(await process(source, mdxRemoveEsmOptions))).toMatchInlineSnapshot(`
      "import x from "y";
      <p>Hi</p>"
    `);
  });

  // ******************************************
  it("with array options - 3", async () => {
    const disableExports = false;
    const disableImports = true;

    const mdxRemoveEsmOptions = [disableExports && "export", disableImports && "import"];

    expect(String(await process(source, mdxRemoveEsmOptions))).toMatchInlineSnapshot(`
      "<p>Hi</p>
      export const b = 1;"
    `);
  });

  // ******************************************
  it("with array options - 4", async () => {
    const disableExports = undefined;
    const disableImports = undefined;

    const mdxRemoveEsmOptions = [disableExports && "export", disableImports && "import"];

    expect(String(await process(source, mdxRemoveEsmOptions))).toMatchInlineSnapshot(`
      "import x from "y";
      <p>Hi</p>
      export const b = 1;"
    `);
  });

  // ******************************************
  it("removes only selected statements from a mixed ESM block while preserving intermediate comments", async () => {
    const input = dedent`
      import x from "y";
      // Page metadata
      export const meta = {
        // Page title
        title: "T",
      };
      // Additional import
      import z from "w";
      // Default export
      export default meta;
      // Re-export
      export * from "v";
      // End of ESM block

      Hi
    `;

    expect(String(await process(input, "import"))).toMatchInlineSnapshot(`
      "export const meta = {
        // Page title
        title: "T",
      };
      // Additional import
      // Default export
      export default meta;
      // Re-export
      export * from "v";
      <p>Hi</p>"
    `);

    expect(String(await process(input, "export"))).toMatchInlineSnapshot(`
      "import x from "y";
      // Page metadata
      // Additional import
      import z from "w";
      <p>Hi</p>"
    `);

    expect(String(await process(input))).toMatchInlineSnapshot(`"<p>Hi</p>"`);

    expect(String(await process(input, ["import", "export"]))).toMatchInlineSnapshot(
      `"<p>Hi</p>"`,
    );
  });
});
