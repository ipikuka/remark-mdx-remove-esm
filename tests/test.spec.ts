import { describe, it, expect } from "vitest";
import dedent from "dedent";

import { process, compilerCreatorMdast } from "./util/index.js";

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
  it("handles multi-statement ESM blocks containing only imports or only exports", async () => {
    const input = dedent`
      import x from "y";
      import z from "w";

      Hi

      export const a = 1;
      export const b = 2;
    `;

    expect(String(await process(input, "import"))).toMatchInlineSnapshot(`
      "<p>Hi</p>
      export const a = 1;
      export const b = 2;"
    `);

    expect(String(await process(input, "export"))).toMatchInlineSnapshot(`
      "import x from "y";
      import z from "w";
      <p>Hi</p>"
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

  // ******************************************
  it.each([
    [
      'export const a = 1; import x from "y"; export const b = 2;',
      "export const a = 1;  export const b = 2;",
    ],
    [
      'export const a = 1;\nimport x from "y"; export const b = 2;',
      "export const a = 1;\n export const b = 2;",
    ],
  ])("removes inline ESM statements without removing adjacent content", (input, expected) => {
    const p = compilerCreatorMdast("import");
    const tree = p.runSync(p.parse(input));
    const node = tree.children[0];

    if (node.type !== "mdxjsEsm") {
      throw new Error("Expected an mdxjsEsm node");
    }

    expect(node.value).toBe(expected);

    expect(node.data?.estree?.body.map(({ type }) => type)).toEqual([
      "ExportNamedDeclaration",
      "ExportNamedDeclaration",
    ]);
  });

  // ****************************************** for test coverage
  it.each([
    "missing data",
    "missing estree",
    "empty estree body",
    "missing position",
    "missing offset",
    "missing first range",
    "missing last range",
    "missing removed statement range",
  ])("preserves mixed ESM nodes with %s", (scenario) => {
    const input = dedent`
      export const a = 1;
      import x from "y";
      export const b = 2;
    `;

    const p = compilerCreatorMdast("import");
    const tree = p.parse(input);
    const node = tree.children[0];

    if (node.type !== "mdxjsEsm") {
      throw new Error("Expected an mdxjsEsm node");
    }

    const { data, position } = node;

    if (!data?.estree || !position) {
      throw new Error("Expected ESTree and position metadata");
    }

    const estree = data.estree;

    switch (scenario) {
      case "missing data":
        delete node.data;
        break;

      case "missing estree":
        delete data.estree;
        break;

      case "empty estree body":
        estree.body = [];
        break;

      case "missing position":
        delete node.position;
        break;

      case "missing offset":
        delete position.start.offset;
        break;

      case "missing first range":
        delete estree.body[0].range;
        break;

      case "missing last range":
        delete estree.body[2].range;
        break;

      case "missing removed statement range":
        delete estree.body[1].range;
        break;
    }

    const original = structuredClone(tree);

    expect(p.runSync(tree)).toEqual(original);
  });
});
