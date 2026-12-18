// The register uses Class-VI while the Students Registry seeds 6th, 7th and 8th.
// Match the entire class label so V and IX–XII can never qualify by prefix.
export function isExamClass(name: string) {
  return /^(?:(?:class|grade)[\s-]*)?(?:vi{1,3}|[678](?:th)?|six(?:th)?|seven(?:th)?|eight(?:h)?)$/i.test(name.trim())
}

export const MAX_EXAM_PAPERS = 15
