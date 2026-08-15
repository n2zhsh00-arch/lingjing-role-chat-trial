import type { Metadata } from "next";
import PasswordResetApp from "../../components/PasswordResetApp";

export const metadata: Metadata = {
  title: "管理员密码重置 · 灵境",
  description: "灵境管理员一次性安全密码重置入口。",
};

export default function AdminPasswordResetPage() {
  return <PasswordResetApp />;
}
