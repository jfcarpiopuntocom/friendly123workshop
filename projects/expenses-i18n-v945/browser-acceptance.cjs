
// App-level acceptance using the existing offline synthetic app fixture.
for (const [name, engine] of [['Chromium', chromium], ['WebKit', webkit]]) {
  test('Expenses i18n actual app (' + name + ')', async () => {
    const web = await engine.launch({headless:true,timeout:12000});
    try {
      const ctx = await context(web);
      const {page} = await seed(ctx);
      page.setDefaultTimeout(6000);
      await ownerLogin(page, 'Expenses i18n ' + name);
      await page.waitForFunction(() => window.__ocPostPinListo === true && typeof window.cargarGastos === 'function', {}, {timeout:10000});
      const welcome = page.locator('#am-welcome.abierto');
      if (await welcome.isVisible()) { await page.locator('#am-welcome-ok').click(); await welcome.waitFor({state:'hidden'}); }
      await page.evaluate(async () => {
        const r = await fetch('/api/gastos', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({concepto:'Expense fixture EN description',monto:12.5,categoria:'rent',metodoPago:'cash',ubicacionId:'todas'})});
        if (!r.ok) throw Error('Synthetic expense fixture: '+await r.text());
      });
      const lang = async l => {
        await page.locator('body > header .oc-lang-btn[data-lang="'+l+'"]').click();
        await page.waitForFunction(l=>window.OCI18n.getLang()===l,l);
      };
      await lang('en');
      await page.locator('button[data-vista="gastos"]').click();
      const view = page.locator('#vista-gastos');
      const summary = view.locator('#gastosResumen');
      await summary.getByText('Expenses this month',{exact:true}).waitFor();
      const before = await api(page,'/api/gastos');
      await view.locator('#gastoMonto').fill('9.25');
      await view.locator('#gastoCategoria').selectOption('rent');
      await lang('es');
      if (process.env.F123_EXPECT_EXPENSES_RED === '1') {
        assert.equal(await view.locator('#gastoMonto').getAttribute('placeholder'),'Amount');
        assert.ok((await summary.innerText()).includes('Expenses this month'));
        console.log('RED witnessed: original Spanish screen retains English summary and placeholder');
        return;
      }
      await summary.getByText('Gastos de este mes',{exact:true}).waitFor();
      assert.equal(await view.locator('#gastoMonto').getAttribute('placeholder'),'Monto');
      assert.equal(await view.locator('#gastoCategoria').getAttribute('title'),'Categoría');
      assert.equal(await view.locator('#gastoMonto').inputValue(),'9.25');
      assert.equal(await view.locator('#gastoCategoria').inputValue(),'rent');
      await view.getByText('Expense fixture EN description',{exact:true}).waitFor();
      await view.getByRole('button',{name:'+ Agregar gasto',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('#gastoMsg')?.textContent==='Escribe una descripción del gasto.');
      await lang('en');
      await summary.getByText('Expenses this month',{exact:true}).waitFor();
      assert.equal(await view.locator('#gastoMsg').innerText(),'Enter a description for the expense.');
      await lang('es');
      await summary.getByText('Gastos de este mes',{exact:true}).waitFor();
      assert.equal(await view.locator('#gastoMsg').innerText(),'Escribe una descripción del gasto.');
      await view.locator('button[title="Editar este gasto"]').first().click();
      await view.getByRole('button',{name:'Guardar',exact:true}).waitFor();
      await view.getByRole('button',{name:'Cancelar',exact:true}).click();
      assert.deepEqual(await api(page,'/api/gastos'),before,'language and validation do not mutate expenses');
    } finally { await web.close(); }
  });
}
