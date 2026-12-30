import { describe, expect, it } from "vitest";
import { calledFrom, callName, nameParts } from "@/lib/names";

describe("what to call someone", () => {
  it.each([
    ["Ada Okafor", null, "Ada"],
    ["ADA OKAFOR", null, "Ada"],
    ["ada okafor", null, "Ada"],
    ["Okafor, Ada", null, "Ada"],
    ["Madonna", null, "Madonna"],
    ["Mary Jane Adeyemi", "Nigeria", "Mary"],
    ["Ọláolúwakitan Adébáyọ̀", "Nigeria", "Ọláolúwakitan"],
    // French-speaking schools
    ["DIALLO Mamadou", "Guinea", "Mamadou"],
    ["NGONO MBARGA Marie Claire", "Cameroon", "Marie Claire"],
    ["DIOP Aminata Fatou", "Senegal", "Aminata"],
    // the start of a name, not the name
    ["Md. Karim Rahman", "Bangladesh", "Karim"],
    ["Mst. Fatema Begum", "Bangladesh", "Fatema"],
    ["K. Ramesh Kumar", "India", "Ramesh"],
    ["Dr Femi Adeyemi", null, "Femi"],
    // these don't stand alone
    ["Abdul Rahman Khan", "Pakistan", "Abdul Rahman"],
    ["Abu Bakar Siddique", "Bangladesh", "Abu Bakar"],
    ["Zia ur Rehman Khan", "Pakistan", "Zia ur Rehman"],
    // the family name comes first
    ["Nguyễn Thị Ánh Tuyết", "Vietnam", "Tuyết"],
    ["Nguyen Van Minh", null, "Minh"],
    ["Tuyet Nguyen", "Vietnam", "Tuyet"],
    ["Lê Thu Hà", "Viet Nam", null],
    ["Wang Xiaoming", "China", "Xiaoming"],
    ["Xiaoming Wang", null, "Xiaoming"],
    ["Kim Min-jun", "South Korea", "Min-jun"],
    ["Kim Min Jun", "South Korea", "Min Jun"],
    ["Tanaka Yuki", "Japan", "Yuki"],
    ["Nagy Anna", "Hungary", "Anna"],
    // the same words are somebody's own name elsewhere
    ["Kim Smith", "United Kingdom", "Kim"],
    ["Lee Johnson", null, "Lee"],
    ["Mai Hassan", "Egypt", "Mai"],
    // it can't tell, so it doesn't say
    ["Wang Chen", "China", null],
    ["Bopha Rith", "Cambodia", null],
    ["", null, null],
    [null, null, null],
  ])("%s from %s is %s", (full, country, said) => expect(callName(full, country)).toBe(said));

  it("greets nobody with an answer typed where the name goes", () => {
    for (const typed of ["Ok", "yeah", "Hello", "Masters", "How do I apply?", "ada@school.edu", "PhD in Physics"]) expect(callName(typed)).toBeNull();
    // these are names
    for (const name of ["Can Yilmaz", "An Tran", "Will Smith", "My Hassan"]) expect(callName(name)).not.toBeNull();
  });

  it("listens to what they said first", () => {
    expect(calledFrom({ preferred_name: "Kitan", legal_first_name: "Ọláolúwakitan" }, "Ọláolúwakitan Adébáyọ̀")).toBe("Kitan");
    expect(calledFrom({ legal_first_name: "ADA CHIAMAKA" }, "Okafor Ada")).toBe("Ada");
    expect(calledFrom({ passport_country: "Vietnam" }, "Phạm Quỳnh Anh")).toBe("Anh");
    expect(calledFrom(null, "Li Na", "China")).toBe("Na");
  });

  it("splits a name for a form only when it can tell", () => {
    expect(nameParts("Ada Chiamaka Okafor")).toEqual({ given: "Ada Chiamaka", family: "Okafor" });
    expect(nameParts("Nguyễn Thị Ánh Tuyết", "Vietnam")).toEqual({ given: "Thị Ánh Tuyết", family: "Nguyễn" });
    expect(nameParts("Suharto", "Indonesia")).toEqual({ given: "Suharto", family: null });
    expect(nameParts("Bopha Rith", "Cambodia")).toEqual({ given: null, family: null });
  });
});
