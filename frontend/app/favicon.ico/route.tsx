import Icon from "../icon";

/**
 * /favicon.ico (browsers ask for it by name): the same generated monogram as /icon, served at that path.
 * A PNG body is read as an icon by every browser that asks for a .ico.
 */
export async function GET() {
  return Icon();
}
