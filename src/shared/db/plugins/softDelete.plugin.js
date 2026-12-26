export const softDeletePlugin = (schema) => {
    schema.add({
        deletedAt: {
            type: Date,
            default: null,
            index: true
        }
    })
    // Lifecycle changes must use conditional service writes, not document saves.
}
