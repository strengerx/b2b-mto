# Category hierarchy

Create a root with name and lowercase slug. To add a child supply parentId. Roots are level 0 and the deepest permitted level is 3. Reads derive visibility from the current parent chain. Breadcrumbs include the selected category; children are direct, descendants are transitive and tree includes the selected node.

PATCH parentId to move a branch, or use null for a root. Renames and moves rebuild descendant snapshots within the transaction. Cycles and moves exceeding maximum depth are rejected. Deactivate active descendants first.

DELETE a leaf without a strategy. On branches pass cascade=moveUp to promote children or cascade=archive to promote and deactivate surviving descendants. Neither option deletes the entire subtree. Any non-deleted assignment anywhere below or on the target blocks removal. Reassign or remove products first. There is no category restore endpoint. [Check or repair derived paths](catalog-integrity.md).
