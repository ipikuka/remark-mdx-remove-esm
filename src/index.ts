import type { Plugin } from "unified";
import type { Root, Node, Literal } from "mdast";
import type { MdxjsEsm } from "mdast-util-mdxjs-esm";
import { remove } from "unist-util-remove";

export type MdxEsmSpecifier = "import" | "export";

export type MdxRemoveEsmOptions =
  MdxEsmSpecifier | (MdxEsmSpecifier | string | boolean | null | undefined | 0)[];

function isLiteral(node: Node): node is Literal {
  return "value" in node;
}

function isMdxjsEsm(node: Literal): node is MdxjsEsm {
  return node.type === "mdxjsEsm";
}

const RemarkMdxRemoveEsm: Plugin<[MdxRemoveEsmOptions?], Root> = (options) => {
  // normalize everything into a clean array
  const raw = Array.isArray(options) ? options : [options];

  // filter for valid specifiers
  const active = raw.filter((o): o is MdxEsmSpecifier => o === "import" || o === "export");

  const hasImport = active.includes("import");
  const hasExport = active.includes("export");

  if (options === undefined || (hasImport && hasExport)) return removeAllEsm();
  if (hasExport) return removeExports();
  if (hasImport) return removeImports();

  function removeAllEsm() {
    return (tree: Root): undefined => {
      remove(tree, "mdxjsEsm");
    };
  }

  function removeExports() {
    return removeStatements("export");
  }

  function removeImports() {
    return removeStatements("import");
  }

  function removeStatements(specifier: MdxEsmSpecifier) {
    const shouldRemove = (type: string): boolean => {
      if (specifier === "import") {
        return type === "ImportDeclaration";
      }

      return (
        type === "ExportNamedDeclaration" ||
        type === "ExportDefaultDeclaration" ||
        type === "ExportAllDeclaration"
      );
    };

    return (tree: Root): undefined => {
      remove(tree, (node) => {
        // type predicate
        if (!isLiteral(node)) return;

        // type predicate
        if (!isMdxjsEsm(node)) return;

        const estree = node.data?.estree;

        if (!estree || !estree.body.length) return;

        // fast path for single-statement ESM nodes
        if (estree.body.length === 1) {
          return shouldRemove(estree.body[0].type);
        }

        const remaining = estree.body.filter(({ type }) => !shouldRemove(type));

        // remove the entire node if no statement remains
        if (!remaining.length) return true;

        // keep the node unchanged if no statement is removed
        if (remaining.length === estree.body.length) return false;

        const offset = node.position?.start.offset;

        if (offset === undefined) return false;

        const firstRange = remaining[0].range;
        const lastRange = remaining[remaining.length - 1].range;

        if (!firstRange || !lastRange) return false;

        // determine the boundaries of the remaining statements
        const startOffset = firstRange[0] - offset;
        const endOffset = lastRange[1] - offset;

        const source = node.value;

        let value = "";
        let cursor = startOffset;

        for (const statement of estree.body) {
          // skip statements that should be preserved
          if (!shouldRemove(statement.type)) continue;

          const range = statement.range;

          if (!range) return false;

          const start = range[0] - offset;
          const end = range[1] - offset;

          // skip statements outside the remaining boundaries
          if (start < startOffset || end > endOffset) continue;

          // preserve the source preceding the removed statement
          value += source.slice(cursor, start);

          cursor = end;

          // remove the empty line left by the removed statement
          if (/(?:^|[\r\n])[ \t]*$/.test(value)) {
            const lineEnding = /^[ \t]*(?:\r\n|\r|\n)/.exec(source.slice(cursor));

            if (lineEnding) {
              value = value.replace(/[ \t]+$/, "");
              cursor += lineEnding[0].length;
            }
          }
        }

        // preserve the remaining source
        value += source.slice(cursor, endOffset);

        // update both mdast value and estree body
        node.value = value;
        estree.body = remaining;

        return false;
      });
    };
  }

  return;
};

export default RemarkMdxRemoveEsm;
