process.env.NODE_ENV ??= "test";
// Integration tests point at a real database; unit tests never connect.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "mysql://grocery:grocery@localhost:3306/grocery_test";
