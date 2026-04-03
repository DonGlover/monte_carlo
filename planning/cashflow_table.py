import sqlite3, json
conn = sqlite3.connect(r'C:\Users\corwyn\AppData\Roaming\monte_carlo\monte-carlo.db')
row = conn.execute('SELECT sim_params FROM scenarios WHERE id=2').fetchone()
params = json.loads(row[0])

inf = params['inflation_mean']['value']
hc_inf = params['healthcare_inflation_rate']['value']
tax_rate = params['effective_income_tax_rate']['value']
std_ded = params.get('standard_deduction', 35500)
ss_cola_eff = params.get('ss_cola_effectiveness', {})
if isinstance(ss_cola_eff, dict): ss_cola_eff = ss_cola_eff.get('value', 1.0)

base_annual = 115930
hc_annual = 18470
retirement_year = 2028
phasedown_year = 2038
phasedown_pct = 0.15

incomes = [
  {'key':'pension',  'amount':15040, 'start':2026,'end':None, 'cola':False,'eff':1.0},
  {'key':'ss_p1',    'amount':50645, 'start':2028,'end':None, 'cola':True, 'eff':ss_cola_eff},
  {'key':'consult',  'amount':60000, 'start':2028,'end':2030, 'cola':False,'eff':1.0},
  {'key':'ss_p2',    'amount':31385, 'start':2028,'end':None, 'cola':True, 'eff':ss_cola_eff},
  {'key':'ann1',     'amount':56839, 'start':2031,'end':None, 'cola':False,'eff':1.0},
  {'key':'ann2',     'amount':26043, 'start':2031,'end':None, 'cola':False,'eff':1.0},
]

print('Year  Age   BaseSpend        HC   TotSpend   Pension    SS-P1   Consult    SS-P2    Ann-1    Ann-2  TotIncome      Tax      Gap  Note')
print('----  ---  ----------  --------  ----------  -------  -------  -------  -------  -------  -------  ---------  -------  -------  -------')

J = 1.0
hc_J = 1.0
for year in range(2026, 2055):
    t = year - 2026
    if t > 0:
        J *= (1 + inf)
        hc_J *= (1 + hc_inf)

    pre_ret = year < retirement_year
    p1_age = year - 1959

    base = base_annual * J
    if year >= phasedown_year:
        base *= (1 - phasedown_pct)
    hc = 0.0 if pre_ret else hc_annual * hc_J  # hc_J has been inflating since 2026
    total_spend = base + hc

    vals = {}
    for s in incomes:
        if year < s['start'] or (s['end'] and year > s['end']):
            vals[s['key']] = 0.0
            continue
        amt = s['amount']
        if s['cola'] and year > s['start']:
            amt *= (1 + inf * s['eff']) ** (year - s['start'])
        vals[s['key']] = amt

    total_income = sum(vals.values())
    std_d = std_ded * J
    tax = 0.0 if pre_ret else max(0.0, total_income - std_d) * tax_rate
    gap = total_income - tax - total_spend

    note = 'PRE-RET' if pre_ret else ('DEFICIT' if gap < 0 else 'SURPLUS')

    p  = vals['pension']
    s1 = vals['ss_p1']
    co = vals['consult']
    s2 = vals['ss_p2']
    a1 = vals['ann1']
    a2 = vals['ann2']

    def c(v): return f'{v:>10,.0f}'
    def c7(v): return f'{v:>7,.0f}'
    def c9(v): return f'{v:>9,.0f}'
    print(f'{year}  {p1_age:>3}{c(base)}{c(hc)[2:]}  {c(total_spend)[2:]}  {c7(p)}  {c7(s1)}  {c7(co)}  {c7(s2)}  {c7(a1)}  {c7(a2)}  {c9(total_income)}  {c7(tax)}  {c7(gap)}  {note}')
