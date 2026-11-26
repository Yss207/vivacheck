declare module "mammoth" {
  export type RawTextResult = {
    value: string;
    messages: Array<{ type: string; message: string }>;
  };

  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<RawTextResult>;

  const mammoth: {
    extractRawText: (input: { arrayBuffer: ArrayBuffer }) => Promise<RawTextResult>;
  };

  export default mammoth;
}
