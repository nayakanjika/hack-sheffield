// /login: the front door. People have no account (their letters live on their device), so "logging
// in" opens their letters. Carers log in with Auth0. Both have a demo login for showing the app.
import type { Metadata } from "next";
import HomeShell from "@/components/home/HomeShell";
import { auth0Configured } from "@/lib/auth0";
import LoginPanel from "./LoginPanel";

export const metadata: Metadata = { title: "Log in · Cubicle" };

export default function LoginPage() {
  return (
    <HomeShell mode="guest" section="Log in">
      <LoginPanel auth0Ready={auth0Configured} />
    </HomeShell>
  );
}
