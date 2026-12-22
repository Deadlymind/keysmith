/** The text inside a Wi-Fi QR code, as phones have read it since the ZXing project wrote it down. */
export interface WifiNetwork {
  name: string;
  password: string;
  hidden: boolean;
}

const escaped = (text: string) => text.replace(/[\\;,":]/g, "\\$&");

/** "WPA" also stands for WPA2 and WPA3 with a password. */
export function wifiText({ name, password, hidden }: WifiNetwork): string {
  return `WIFI:T:WPA;S:${escaped(name)};P:${escaped(password)};${hidden ? "H:true;" : ""};`;
}

export type WifiProblem = "no name" | "long name" | "short password" | "long password" | "foreign characters";

/** Why a router or a phone would refuse the network, or undefined. */
export function wifiProblem({ name, password }: Pick<WifiNetwork, "name" | "password">): WifiProblem | undefined {
  if (name === "") return "no name";
  if (new TextEncoder().encode(name).length > 32) return "long name";
  if (/[^ -~]/.test(password)) return "foreign characters";
  if (password.length < 8) return "short password";
  return password.length > 63 ? "long password" : undefined;
}
