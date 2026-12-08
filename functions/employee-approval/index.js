import { Client, Users } from "node-appwrite";

export default async ({ req, res, log, error }) => {
  try {
    const client = new Client()
      .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
      .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
      .setKey(process.env.APPWRITE_API_KEY);

    const users = new Users(client);

    const { userId, status } = JSON.parse(req.body || "{}");

    if (!userId || !["approved", "rejected"].includes(status)) {
      return res.json({ success: false, message: "Invalid request" }, 400);
    }

    await users.updateStatus(userId, status === "approved");

    return res.json({ success: true, status });
  } catch (err) {
    error(err.message);
    return res.json({ success: false, message: "Approval failed" }, 500);
  }
};