import {test,expect} from "@playwright/test";
for(const role of [1,4,8,3]){
  test("eligible role "+role+" uses scoped guest editor and mode parity",async({page})=>{
    await page.setViewportSize({width:1280,height:900});
    await page.goto("/tests/browser/smart-booking/index.html?role="+role);
    await expect(page.getByTestId("role-eligible")).toHaveText("true");
    await expect(page.getByTestId("valid")).toHaveText("true");
    const slot=page.locator("[data-dvi-smart-rooms-slot]");
    await expect(slot.getByRole("button",{name:/1 Room, 2 Adults/})).toBeVisible();
    const partnerBox=await page.locator('[data-field="agentId"]').boundingBox();const slotBox=await slot.boundingBox();
    expect(partnerBox&&slotBox).toBeTruthy();expect(Math.abs(partnerBox!.y-slotBox!.y)).toBeLessThan(5);expect(slotBox!.x).toBeGreaterThan(partnerBox!.x);
    await expect(page.getByRole("group",{name:"Hotel Category"}).getByRole("button")).toHaveCount(4);
    await slot.getByRole("button",{name:/1 Room, 2 Adults/}).click();
    const dialog=page.getByRole("dialog",{name:"Tours rooms and guests"});
    await expect(dialog).toBeVisible();await expect(dialog.getByText("Group 40 Rooms")).toBeVisible();
    await dialog.getByRole("button",{name:"Increase Adults",exact:true}).click();
    await dialog.getByRole("button",{name:"Cancel"}).click();
    await expect(slot.getByRole("button",{name:/1 Room, 2 Adults/})).toBeVisible();
    await page.getByRole("button",{name:"Cabs",exact:true}).click();
    await slot.getByRole("button",{name:/2 Adults, 0 Children/}).click();
    await page.getByRole("button",{name:"Increase Children",exact:true}).click();
    await page.getByRole("button",{name:"Done"}).click();
    await page.getByRole("button",{name:"Tours & Bookings",exact:true}).click();
    await expect(slot.getByRole("button",{name:/1 Room, 2 Adults, 1 Children/})).toBeVisible();
    await expect(page.getByTestId("valid")).toHaveText("false");
    await slot.getByRole("button",{name:/1 Room, 2 Adults, 1 Children/}).click();
    await dialog.getByLabel("Age of child 1",{exact:true}).selectOption("8");
    await dialog.getByRole("button",{name:"Apply",exact:true}).click();
    await expect(page.getByTestId("valid")).toHaveText("true");
  });
}
test("mobile guest field wraps and stays usable",async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto("/tests/browser/smart-booking/index.html?role=8");
  const slot=page.locator("[data-dvi-smart-rooms-slot]");await expect(slot.getByRole("button",{name:/1 Room, 2 Adults/})).toBeVisible();
  const b=await slot.boundingBox();expect(b).toBeTruthy();expect(b!.x+b!.width).toBeLessThanOrEqual(391);
  await slot.getByRole("button",{name:/1 Room, 2 Adults/}).click();await expect(page.getByRole("dialog",{name:"Tours rooms and guests"})).toBeVisible();
});
for(const role of [2,6,9])test("excluded role "+role+" retains original summary",async({page})=>{await page.goto("/tests/browser/smart-booking/index.html?role="+role);await expect(page.getByTestId("role-eligible")).toHaveText("false");await expect(page.getByText("Booking Summary",{exact:true})).toBeVisible();await expect(page.locator("[data-dvi-smart-rooms-slot]")).toHaveCount(0);});
