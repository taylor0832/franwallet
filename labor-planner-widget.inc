<section class="fw-calculator" aria-labelledby="first-week-title">
<h2 id="first-week-title">Plan labor for your first week</h2>
<p>You do not need payroll history yet. Use your own projections and minimum coverage assumptions. This calculator works in your browser without sending your financial inputs.</p>
<form id="first-week-labor">
<div class="fw-fields">
<label>Projected weekly net sales ($)<input name="weekly_net_sales" type="number" min="0" max="100000000" step=".01" required></label>
<label>Your all-in labor target (%)<input name="target_percent" type="number" min="0" max="100" step=".01" required></label>
<label>Loaded variable hourly cost ($)<input name="loaded_hourly_cost" type="number" min=".01" max="1000" step=".01" required></label>
<label>Weekly fixed labor cost ($)<input name="weekly_fixed_labor" type="number" min="0" max="10000000" step=".01" required></label>
<label>Minimum variable paid coverage hours<input name="minimum_coverage_hours" type="number" min="0" max="10000" step=".1" required></label>
<label>Planned variable paid hours (optional)<input name="planned_hours" type="number" min="0" max="10000" step=".1"></label>
</div>
<p>Exclude salaried hours from variable paid hours and include their cost in fixed labor. Choose coverage for your own location; illustrative numbers are not a benchmark.</p>
<button class="fw-button" type="submit">Calculate my labor budget</button> <button class="fw-button fw-secondary" type="button" data-example>Try an example</button>
<div id="first-week-results" role="status" aria-live="polite"></div>
</form>
<noscript><p>Target labor dollars = projected weekly net sales × chosen labor percentage. Affordable variable hours = max(0, target dollars minus fixed labor) ÷ loaded hourly rate. Review any conflict with the minimum staffing requirement before scheduling.</p></noscript>
<p><a class="fw-button" href="/wallet.html?intent=new&amp;campaign=fran_launch">Create a free location wallet</a></p>
<p>Opening soon? <a href="/franchise-services/">Explore payroll, formation and accounting support.</a> Service fees are separate.</p>
</section>
<script type="module" src="/labor-planner-widget.mjs"></script>
