import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod"; // Assuming Zod is available or we use basic validation
import { db } from "@/lib/db";
import { authConfig } from "./auth.config";

async function getUser(email: string) {
    try {
        const user = await db.user.findUnique({ where: { email } });
        return user;
    } catch (error) {
        console.error("Failed to fetch user:", error);
        throw new Error("Failed to fetch user.");
    }
}

export const { auth, signIn, signOut, handlers } = NextAuth({
    ...authConfig,
    providers: [
        Credentials({
            async authorize(credentials) {
                const parsedCredentials = z
                    .object({ email: z.string().email(), password: z.string().min(6) })
                    .safeParse(credentials);

                if (parsedCredentials.success) {
                    const { email, password } = parsedCredentials.data;
                    const user = await getUser(email);
                    if (!user) return null;

                    if (user.status === "REJECTED" || user.status === "SUSPENDED") {
                        console.warn(`Blocked login attempt for ${email} with status ${user.status}`);
                        return null;
                    }

                    const passwordsMatch = await bcrypt.compare(password, user.password);
                    if (passwordsMatch) {
                        try {
                            await db.systemLog.create({
                                data: {
                                    action: "USER_LOGIN",
                                    description: `User verified login: ${email}`,
                                    userId: user.id
                                }
                            });
                        } catch (e) {
                            console.error("Failed to log login", e)
                        }
                        return user;
                    }
                }
                console.log("Invalid credentials");
                return null;
            },
        }),
    ],
});
