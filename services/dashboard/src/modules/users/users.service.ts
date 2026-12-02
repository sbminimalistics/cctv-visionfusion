import { hash, verify } from "@node-rs/argon2";
import type { Database } from "../../db/client";

// custom domain error so Hono error handler can return 409 Conflict cleanly
export class UserAlreadyExistsError extends Error {
  constructor(message = "A user with this email or username already exists") {
    super(message);
    this.name = "UserAlreadyExistsError";
  }
}

// P\pre-computed dummy Argon2id hash used when an email/username is not found during login,
// preventing attackers from using response-time differences to enumerate valid accounts
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$c29tZXJhbmRvbXNhbHQ$Rhw+0b2Z9Q7Q2x5Y1w3E4r5T6y7U8i9O0p1A2s3D4f5";

const ARGON2_OPTIONS = {
  memoryCost: 19456, // 19 MiB (OWASP minimum recommended for Argon2id)
  timeCost: 2,
  parallelism: 1,
};

export function createUsersService({ db }: { db: Database }) {
  return {
    /**
     * registers a new user with an Argon2id hashed password
     * throws UserAlreadyExistsError on unique constraint violation
     */
    async create({
      email,
      username,
      password,
    }: {
      email: string;
      username?: string;
      password: string;
    }) {
      const passwordHash = await hash(password, ARGON2_OPTIONS);

      try {
        return await db
          .insertInto("users")
          .values({
            email,
            username: username ?? null,
            password_hash: passwordHash,
          })
          .returning(["id", "email", "username", "created_at"])
          .executeTakeFirstOrThrow();
      } catch (err: any) {
        // Postgres unique_violation error code
        if (err?.code === "23505") {
          throw new UserAlreadyExistsError();
        }
        throw err;
      }
    },

    /**
     * returns the safe user object if valid and active, or null otherwise
     */
    async verifyCredentials(identifier: string, password: string) {
      const user = await db
        .selectFrom("users")
        .select(["id", "email", "username", "password_hash", "is_active"])
        .where((eb) =>
          eb.or([
            eb("email", "=", identifier),
            eb("username", "=", identifier),
          ])
        )
        .executeTakeFirst();

      if (!user) {
        // run dummy verification so non-existent users take the same time to verify as real users
        await verify(DUMMY_PASSWORD_HASH, password).catch(() => false);
        return null;
      }

      const isPasswordValid = await verify(user.password_hash, password).catch(
        () => false
      );

      if (!isPasswordValid || !user.is_active) {
        return null;
      }

      return {
        id: user.id,
        email: user.email,
        username: user.username,
      };
    },

    async findById(id: string) {
      return await db
        .selectFrom("users")
        .select(["id", "email", "username", "is_active", "created_at"])
        .where("id", "=", id)
        .executeTakeFirst();
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
