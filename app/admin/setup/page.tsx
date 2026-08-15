import type { Metadata } from "next";
import PasswordResetApp from "../../components/PasswordResetApp";

export const metadata: Metadata = {
  title: "创建最高管理员 · 灵境",
  description: "灵境所有者一次性最高管理员创建入口。",
};

export default function AdminSetupPage() {
  return <PasswordResetApp />;
}
