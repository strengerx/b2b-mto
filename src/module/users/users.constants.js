export const ROLES = {
    ADMIN: "ADMIN",
    MANAGER: "MANAGER",
    STAFF: "STAFF",
    CLIENT: "CLIENT"
}

export const USER_FIELDS = Object.freeze({
    public: [
        "_id",
        "name",
        "email",
        "role",
        "isActive",
        "emailVerified",
        "createdAt",
        "updatedAt"
    ],

    create: [
        "name",
        "email",
        "password"
    ],

    update: [
        "name",
        "email"
    ],

    roleUpdate: [
        "role"
    ],

    admin: [
        "_id",
        "name",
        "email",
        "role",
        "isActive",
        "emailVerified",
        "createdAt",
        "updatedAt",
        "__v"
    ]
});
